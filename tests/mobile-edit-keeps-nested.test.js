// A mobile edit saves with a PUT, which replaces the record: nested entries the
// form has no field for (the other keys of a map) must be sent back unchanged.
//
// Run: node tests/mobile-edit-keeps-nested.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const record = { id: 'r1', name: 'a', attributes: { username: 'u', region: 'eu' } };
let popup, sent;
const w = {
    console,
    Layer8MPopup: { show(p) { popup = p; }, close() {} },
    Layer8MConfig: { resolveEndpoint: (e) => e },
    Layer8MUtils: { showSuccess() {}, showError(m) { throw new Error(m); } },
    Layer8MAuth: { get: async () => ({ list: [record] }), put: async (_, data) => { sent = data; } },
    Layer8MForms: {
        renderForm: () => '', validateForm: () => [],
        getFormData: () => ({ name: 'b', attributes: { username: '' } })
    }
};
w.window = w;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../m/js/layer8m-nav-crud.js'), 'utf8'), w);

(async () => {
    const form = { sections: [{ fields: [{ key: 'name' }, { key: 'attributes.username' }] }] };
    await w.Layer8MNavCrud.openServiceForm({ label: 'Items', model: 'Item', idField: 'id', endpoint: '/x' }, form, record);
    await popup.onSave({ body: {} });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(sent)),
        { id: 'r1', name: 'b', attributes: { username: '', region: 'eu' } });
    console.log('PASS an edit keeps the nested entries it does not show');
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
