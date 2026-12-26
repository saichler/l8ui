// L8Chat while the chat services are not up (every request answers 404).
//
// The chat starts with the app. Its background loads must not reject: probler's
// app.js ends the session on an unhandled rejection, so logging in before the
// chat router was up logged the user out. They are retried until they succeed.
//
// Run: node tests/l8chat-unavailable.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const timers = [];
const errors = [];
let socket;
const ctx = {
    window: {},
    console: { error: (...a) => errors.push(a.join(' ')) },
    sessionStorage: { bearerToken: 'tok' },
    location: { protocol: 'http:', host: 'test' },
    fetch: () => Promise.resolve({}),
    WebSocket: function() { socket = this; },
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    setInterval: () => 0,
};
ctx.window.addEventListener = () => {};
vm.createContext(ctx);
const load = (f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx);
load('shared/layer8d-websocket.js');
ctx.Layer8DWebSocket = ctx.window.Layer8DWebSocket;
ctx.L8ChatStore = { PEER_USER: 1 };
ctx.L8ChatApi = { quoteList: (v) => '[' + v.join(',') + ']' };
load('l8chat/l8chat-core-live.js');

const unhandled = [];
process.on('unhandledRejection', (e) => unhandled.push(e));
const settle = () => new Promise((r) => setTimeout(r, 10));
const fire = () => timers.splice(0).forEach((t) => t.fn());

let up = false;
let peersSet = 0;
const ok = {};
const live = ctx.window.L8ChatLive.create({
    tanto: 'tanto',
    store: { me: 'u1', peers: [{ unreadConversationIds: ['c1'] }], pending: {},
        setPeers: () => peersSet++, applyStatus() {}, lastNotif: () => 0, newestSeq: () => 0 },
    api: {
        names: () => Promise.resolve({}),
        patch: () => Promise.reject(new Error('404 page not found')),
        query: (key, text, reg) => {
            if (reg) ctx.Layer8DWebSocket.registerQuery(reg.id, reg.owner, '/' + key, text, reg.hooks);
            if (!up) return Promise.reject(new Error('404 page not found'));
            ok[key] = (ok[key] || 0) + 1;
            return Promise.resolve([]);
        },
    },
});

(async () => {
    ctx.Layer8DWebSocket.init();
    socket.onopen();
    live.start();
    await settle();
    assert.deepStrictEqual(unhandled, [], 'start');
    assert.strictEqual(errors.length, 2, 'both failed loads are logged');
    assert.deepStrictEqual(timers.map((t) => t.ms), [2000, 2000]);

    fire();
    await settle();
    assert.deepStrictEqual(timers.map((t) => t.ms), [4000, 4000], 'the delay grows');

    live.watchConversations(); // the panel opens: replaces the pending retry
    live.poll();
    socket.onopen();           // websocket reconnect
    await settle();
    assert.deepStrictEqual(unhandled, [], 'open, poll and reconnect');

    up = true;
    fire();
    await settle();
    assert.strictEqual(peersSet, 1, 'the peers load once the service is up');
    assert.strictEqual(ok.conv, 1, 'one registration, not one per superseded retry');
    assert.strictEqual(ok.stat, 1);
    assert.strictEqual(timers.length, 0, 'nothing is retried after success');
    assert.deepStrictEqual(unhandled, []);
    console.log('l8chat-unavailable: all checks passed');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
