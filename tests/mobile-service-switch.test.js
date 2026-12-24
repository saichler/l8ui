// Every mobile service renders in the same container, so opening one must stop
// the view of the one left: its listeners are released, and a fetch still on
// its way does not render over the new list.
//
// Run: node tests/mobile-service-switch.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const load = (ctx, file) => vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../m/js', file), 'utf8'), ctx);

(async () => {
    // Opening a service destroys the active view.
    const log = [];
    const w = {
        console,
        document: { getElementById: (id) => id === 'service-table-container' ? {} : null },
        Layer8MModuleRegistry: { all: () => [{ getColumns: () => [], getFormDef: () => ({}) }] },
        Layer8MViewFactory: { create: (_, o) => ({
            init() { log.push('init ' + o.modelName); }, destroy() { log.push('destroy ' + o.modelName); }
        }) }
    };
    w.window = w;
    load(w, 'layer8m-nav-data.js');
    w.Layer8MNavData.loadServiceData({ key: 'a', label: 'A', model: 'A', idField: 'id' });
    w.Layer8MNavData.loadServiceData({ key: 'b', label: 'B', model: 'B', idField: 'id' });
    assert.deepStrictEqual(log, ['init A', 'destroy A', 'init B']);

    // A destroyed table ignores the response of a fetch it had started.
    const t = { console, Layer8MAuth: {}, Layer8DWebSocket: { release() { log.push('release'); }, registerQuery: () => ({}) } };
    t.window = t;
    load(t, 'layer8m-table.js');
    load(t, 'layer8m-table-realtime.js');
    for (const outcome of ['answered', 'failed']) {
        const table = Object.create(t.window.Layer8MTable.prototype);
        let rendered = 0;
        Object.assign(table, { config: { endpoint: '/x', modelName: 'X', columns: [], rowsPerPage: 15, realtime: true },
            render() { rendered++; } });
        let settle;
        t.Layer8MAuth.get = () => new Promise((ok, bad) => { settle = outcome === 'answered' ? () => ok({ list: [{}] }) : () => bad(new Error('x')); });
        const fetching = table.fetchData(1);
        table.destroy();
        const before = rendered;
        settle();
        await fetching;
        assert.strictEqual(rendered, before, `a destroyed table rendered after its fetch ${outcome}`);
    }
    console.log('PASS a service left behind stops');
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
