// A select edits a protobuf enum, whose JSON must be a number: the server
// refuses "1" ("invalid value for enum field"). Both the desktop and the mobile
// forms must collect numbers, keep text options as text, and send no value for
// nothing picked (mobile null, desktop leaves the field out). A currency id (part of a money field) stays a string.
//
// Run: NODE_PATH=<dir with playwright's node_modules> node tests/select-values.test.js
const { chromium } = require('playwright');
const path = require('path');

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    const formDef = { title: 'Config', sections: [{ title: 'Config', fields: [
        { key: 'type', label: 'Type', type: 'select', options: { 0: 'Unspecified', 1: 'SMTP', 2: 'Webhook' } },
        { key: 'state', label: 'State', type: 'select', options: { 0: 'Unspecified', 1: 'On' } },
        { key: 'region', label: 'Region', type: 'select', options: { eu: 'Europe', us: 'US' } },
        { key: 'empty', label: 'Empty', type: 'select', options: { 1: 'One' } }
    ] }] };
    const record = { type: 2, state: 0, region: 'eu', empty: null };
    const want = { mobile: JSON.stringify(record), desktop: '{"type":2,"state":0,"region":"eu"}' };
    const results = {};

    await page.goto('file://' + path.join(__dirname, 'mobile-nested-fields.html'));
    results.mobile = await page.evaluate((a) => {
        const box = document.createElement('div');
        box.innerHTML = Layer8MForms.renderForm(a.formDef, a.record);
        document.body.appendChild(box);
        return Layer8MForms.getFormData(box);
    }, { formDef, record });
    const money = await page.evaluate(() => {
        const box = document.createElement('div');
        box.innerHTML = '<select name="price.__currencyId"><option value="840" selected>USD</option></select>' +
            '<input name="price.__amount" value="1250">';
        return Layer8MForms.getFormData(box);
    });

    await page.goto('file://' + path.join(__dirname, 'reference-ids.html'));
    results.desktop = await page.evaluate((a) => {
        const selects = Object.entries(a.record).map(([k, v]) =>
            '<select name="' + k + '"><option value="' + (v === null ? '' : v) + '" selected></option></select>').join('');
        document.body.insertAdjacentHTML('beforeend', '<form id="layer8d-edit-form">' + selects + '</form>');
        return Layer8DFormsData.collectFormData(a.formDef);
    }, { formDef, record });

    let failed = 0;
    const check = (name, got, expected) => {
        const ok = got === expected;
        if (!ok) failed++;
        console.log((ok ? 'PASS ' : 'FAIL ') + name + ' ' + got);
    };
    for (const shell of ['desktop', 'mobile']) check(shell, JSON.stringify(results[shell]), want[shell]);
    check('money', JSON.stringify(money), JSON.stringify({ price: { amount: 1250, currencyId: '840' } }));
    errors.forEach(e => console.log('PAGE ERROR ' + e));
    await browser.close();
    process.exit(failed || errors.length ? 1 : 0);
})();
