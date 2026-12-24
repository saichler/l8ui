/*
© 2025 Sharon Aicler (saichler@gmail.com)

Layer 8 Ecosystem is licensed under the Apache License, Version 2.0.
You may obtain a copy of the License at:

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/
/**
 * Layer8MForms - Form handling for mobile
 * Desktop Equivalent: shared/layer8d-forms.js
 *
 * Reference fields match desktop EXACTLY:
 * - Uses Layer8MReferenceRegistry for model configurations
 * - Uses data-ref-id, data-ref-config, data-ref-item attributes
 * - Uses L8Query format for fetching display values
 *
 * Field renderers are in mobile-forms-fields.js (Layer8MFormFields)
 */
(function() {
    'use strict';

    /**
     * Deep property access for dot-notation keys (e.g., 'auditInfo.createdBy')
     * Matches desktop getNestedValue in layer8d-forms-fields.js
     */
    function getNestedValue(obj, key) {
        if (!obj || !key) return undefined;
        if (!key.includes('.')) return obj[key];
        return key.split('.').reduce(function(o, k) { return o && o[k]; }, obj);
    }

    /**
     * Deep property write for dot-notation keys (e.g., 'policy.names' sets
     * obj.policy.names). Matches desktop setNestedValue in layer8d-forms-data.js
     */
    function setNestedValue(obj, key, value) {
        const parts = key.split('.');
        let current = obj;
        for (let i = 0; i < parts.length - 1; i++) {
            if (!current[parts[i]] || typeof current[parts[i]] !== 'object') current[parts[i]] = {};
            current = current[parts[i]];
        }
        current[parts[parts.length - 1]] = value;
    }

    window.Layer8MForms = {
        /**
         * Render a form field based on type
         * Delegates to Layer8MFormFields for actual rendering
         * In read-only mode, uses desktop formatFieldDisplayValue for parity
         */
        renderField(fieldConfig, value, readonly = false) {
            const type = fieldConfig.type || 'text';
            const F = Layer8MFormFields;

            // Read-only mode: use unified display formatting (matches desktop exactly)
            if (readonly) {
                return F.renderReadOnlyField(fieldConfig, value);
            }

            switch (type) {
                case 'text':
                case 'email':
                case 'tel':
                    return F.renderTextField(fieldConfig, value, readonly);
                case 'number':
                    return F.renderNumberField(fieldConfig, value, readonly);
                case 'textarea':
                    return F.renderTextareaField(fieldConfig, value, readonly);
                case 'date':
                    return F.renderDateField(fieldConfig, value, readonly);
                case 'select':
                    return F.renderSelectField(fieldConfig, value, readonly);
                case 'checkbox':
                    return F.renderCheckboxField(fieldConfig, value, readonly);
                case 'toggle':
                    return F.renderToggleField(fieldConfig, value, readonly);
                case 'slider':
                    return F.renderSliderField(fieldConfig, value, readonly);
                case 'time':
                    return F.renderTimeField(fieldConfig, value, readonly);
                case 'tags':
                    return F.renderTagsField(fieldConfig, value, readonly);
                case 'multiselect':
                    return F.renderMultiselectField(fieldConfig, value, readonly);
                case 'richtext':
                    return F.renderRichtextField(fieldConfig, value, readonly);
                case 'period':
                    return F.renderPeriodField(fieldConfig, value, readonly);
                case 'money':
                    return F.renderMoneyField(fieldConfig, value, readonly);
                case 'currency':
                    return F.renderCurrencyField(fieldConfig, value, readonly);
                case 'percentage':
                    return F.renderPercentageField(fieldConfig, value, readonly);
                case 'phone':
                    return F.renderPhoneField(fieldConfig, value, readonly);
                case 'ssn':
                    return F.renderSSNField(fieldConfig, value, readonly);
                case 'reference':
                    return F.renderReferenceField(fieldConfig, value, readonly);
                case 'url':
                    return F.renderUrlField(fieldConfig, value, readonly);
                case 'rating':
                    return F.renderRatingField(fieldConfig, value, readonly);
                case 'hours':
                    return F.renderHoursField(fieldConfig, value, readonly);
                case 'ein':
                    return F.renderEinField(fieldConfig, value, readonly);
                case 'routingNumber':
                    return F.renderRoutingNumberField(fieldConfig, value, readonly);
                case 'colorCode':
                    return F.renderColorCodeField(fieldConfig, value, readonly);
                case 'inlineTable':
                    return F.renderInlineTableField(fieldConfig, value, readonly);
                case 'file':
                    return F.renderFileField(fieldConfig, value, readonly);
                default:
                    return F.renderTextField(fieldConfig, value, readonly);
            }
        },

        /**
         * Render a complete form from definition
         */
        renderForm(formDef, data = {}, readonly = false) {
            const esc = Layer8MUtils.escapeHtml;
            const sections = formDef.sections;
            const usesTabs = readonly && sections && sections.length > 1;

            let html = '<form class="mobile-form' + (usesTabs ? ' mobile-form-tabbed' : '') + '">';

            if (usesTabs) {
                // Tabbed layout matching desktop for multi-section read-only forms
                html += '<div class="mobile-form-tabs">';
                sections.forEach((section, idx) => {
                    const active = idx === 0 ? ' active' : '';
                    html += '<div class="mobile-form-tab' + active + '" data-tab="tab-' + idx + '">' + esc(section.title || '') + '</div>';
                });
                html += '</div>';

                html += '<div class="mobile-form-tab-content">';
                sections.forEach((section, idx) => {
                    const active = idx === 0 ? ' active' : '';
                    html += '<div class="mobile-form-tab-pane' + active + '" data-pane="tab-' + idx + '">';

                    const fields = section.fields;
                    for (let i = 0; i < fields.length; i++) {
                        const field1 = fields[i];

                        // Inline tables span full width
                        if (field1.type === 'inlineTable') {
                            html += this.renderField(field1, getNestedValue(data, field1.key), true);
                            continue;
                        }

                        // Pair fields into 2-column rows matching desktop
                        const field2 = fields[i + 1];
                        if (field2 && field2.type !== 'inlineTable') {
                            html += '<div class="mobile-form-field-row">';
                            html += this.renderField(field1, getNestedValue(data, field1.key), true);
                            html += this.renderField(field2, getNestedValue(data, field2.key), true);
                            html += '</div>';
                            i++;
                        } else {
                            html += this.renderField(field1, getNestedValue(data, field1.key), true);
                        }
                    }

                    html += '</div>';
                });
                html += '</div>';
            } else if (sections) {
                // Stacked layout for single-section or editable forms
                sections.forEach(section => {
                    html += '<div class="mobile-form-section">';
                    if (section.title) {
                        html += '<h3 class="mobile-form-section-title">' + esc(section.title) + '</h3>';
                    }
                    section.fields.forEach(field => {
                        const value = getNestedValue(data, field.key);
                        html += this.renderField(field, value, readonly || field.readonly);
                    });
                    html += '</div>';
                });
            } else if (formDef.fields) {
                formDef.fields.forEach(field => {
                    const value = getNestedValue(data, field.key);
                    html += this.renderField(field, value, readonly || field.readonly);
                });
            }

            html += '</form>';
            return html;
        },

        /**
         * Get form data from container
         * Reference fields: get ID from data-ref-id attribute (matches desktop)
         */
        getFormData(container) {
            const form = container.querySelector('form') || container;
            const formData = {};

            form.querySelectorAll('input, select, textarea').forEach(input => {
                if (!input.name) return;

                // Reference fields - get ID from data-ref-id (matches desktop collectFormData)
                if (input.classList.contains('reference-input')) {
                    const refId = input.dataset.refId;
                    if (refId && refId !== '' && refId !== 'undefined') {
                        // Every Layer 8 ID is a string UUID: keep it as picked.
                        formData[input.name] = refId;
                    } else {
                        formData[input.name] = null;
                    }
                    return;
                }

                if (input.type === 'checkbox' || input.classList.contains('l8-toggle-input')) {
                    // Protobuf bool fields take true/false (a number is rejected), as desktop sends.
                    formData[input.name] = input.checked;
                } else if (input.dataset.format === 'currency') {
                    formData[input.name] = Layer8FieldParsers.dollarsToCents(input.value || 0);
                } else if (input.dataset.format === 'percentage') {
                    formData[input.name] = parseFloat(input.value || 0) / 100;
                } else if (input.dataset.format === 'hours') {
                    const parts = (input.value || '').split(':');
                    if (parts.length === 2) {
                        formData[input.name] = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
                    } else {
                        formData[input.name] = 0;
                    }
                } else if (input.type === 'date' || input.dataset.zeroLabel) {
                    // Handle date fields - check for "Current"/"N/A" zero values (matches desktop)
                    const dateVal = (input.value || '').trim().toLowerCase();
                    if (dateVal === 'current' || dateVal === 'n/a' || input.dataset.isZero === 'true') {
                        formData[input.name] = 0;
                    } else if (dateVal === '') {
                        formData[input.name] = 0;
                    } else {
                        formData[input.name] = Layer8MUtils.parseDateToTimestamp(input.value) || 0;
                    }
                } else if (input.type === 'number') {
                    formData[input.name] = parseFloat(input.value) || 0;
                } else if (input.tagName === 'SELECT' && !input.name.includes('.__')) {
                    // An enum is sent as its number, as desktop sends it: the server
                    // refuses a number in a string. The parts of a compound field
                    // (money, period) are read as they are below.
                    const picked = input.value;
                    formData[input.name] = picked === '' ? null : (/^-?\d+$/.test(picked) ? parseInt(picked, 10) : picked);
                } else {
                    formData[input.name] = input.value;
                }
            });

            // Post-process inline table fields (hidden JSON inputs)
            form.querySelectorAll('input[data-inline-table-data]').forEach(hiddenInput => {
                const key = hiddenInput.name;
                if (hiddenInput.value) {
                    try { formData[key] = JSON.parse(hiddenInput.value); } catch (e) { formData[key] = []; }
                }
            });

            // Post-process tags fields (hidden JSON inputs)
            form.querySelectorAll('input[data-tags-value]').forEach(hiddenInput => {
                const key = hiddenInput.name;
                if (hiddenInput.value) {
                    try { formData[key] = JSON.parse(hiddenInput.value); } catch (e) { formData[key] = []; }
                }
            });

            // Post-process multiselect fields (hidden JSON inputs)
            form.querySelectorAll('input[data-multiselect-value]').forEach(hiddenInput => {
                const key = hiddenInput.name;
                if (hiddenInput.value) {
                    try { formData[key] = JSON.parse(hiddenInput.value); } catch (e) { formData[key] = []; }
                }
            });

            // Post-process richtext fields (contenteditable divs)
            form.querySelectorAll('.l8-richtext-editor[data-field-key]').forEach(editor => {
                const key = editor.dataset.fieldKey;
                let html = editor.innerHTML || '';
                html = html.replace(/<script[\s\S]*?<\/script>/gi, '');
                html = html.replace(/\s*on\w+\s*=\s*(['"])[^'"]*\1/gi, '');
                formData[key] = html.trim() || null;
            });

            // Post-process money compound fields (__currencyId + __amount → Money object)
            const moneyKeys = new Set();
            for (const key of Object.keys(formData)) {
                if (key.endsWith('.__amount')) moneyKeys.add(key.replace('.__amount', ''));
            }
            for (const baseKey of moneyKeys) {
                const cents = formData[baseKey + '.__amount'];
                const currId = formData[baseKey + '.__currencyId'];
                formData[baseKey] = cents != null ? { amount: parseInt(cents, 10) || 0, currencyId: currId || '' } : null;
                delete formData[baseKey + '.__amount'];
                delete formData[baseKey + '.__currencyId'];
            }

            // Post-process period compound fields (__periodType + __periodYear + __periodValue → L8Period object)
            const periodKeys = new Set();
            for (const key of Object.keys(formData)) {
                if (key.endsWith('.__periodType')) periodKeys.add(key.replace('.__periodType', ''));
            }
            for (const baseKey of periodKeys) {
                const pt = parseInt(formData[baseKey + '.__periodType'], 10) || 0;
                const py = parseInt(formData[baseKey + '.__periodYear'], 10) || 0;
                const pv = parseInt(formData[baseKey + '.__periodValue'], 10) || 0;
                formData[baseKey] = pt ? { periodType: pt, periodYear: py, periodValue: pv } : null;
                delete formData[baseKey + '.__periodType'];
                delete formData[baseKey + '.__periodYear'];
                delete formData[baseKey + '.__periodValue'];
            }

            // A dotted key edits a nested field ('policy.names' ->
            // { policy: { names } }), as desktop collects it.
            for (const key of Object.keys(formData)) {
                if (!key.includes('.')) continue;
                const value = formData[key];
                delete formData[key];
                setNestedValue(formData, key, value);
            }

            return formData;
        },

        /**
         * Validate form
         */
        validateForm(container) {
            const form = container.querySelector('form') || container;
            const errors = [];

            form.querySelectorAll('[required]').forEach(input => {
                let isEmpty = !input.value || input.value.trim() === '';

                // For reference inputs, also check data-ref-id
                if (input.classList.contains('reference-input')) {
                    const refId = input.dataset.refId;
                    isEmpty = !refId || refId === '' || refId === 'undefined';
                }

                if (isEmpty) {
                    const label = form.querySelector(`label[for="${input.name}"]`)?.textContent ||
                                  input.closest('.mobile-form-field')?.querySelector('.mobile-form-label')?.textContent ||
                                  input.name;
                    errors.push(`${label.replace(' *', '')} is required`);
                    input.classList.add('error');
                } else {
                    input.classList.remove('error');
                }
            });

            return errors;
        },

        /**
         * Show form errors
         */
        showErrors(container, errors) {
            const existing = container.querySelector('.mobile-form-errors');
            if (existing) existing.remove();

            if (errors.length === 0) return;

            const errorHtml = `
                <div class="mobile-form-errors">
                    ${errors.map(e => `<div class="mobile-form-error">${Layer8MUtils.escapeHtml(e)}</div>`).join('')}
                </div>
            `;

            const form = container.querySelector('form') || container;
            form.insertAdjacentHTML('afterbegin', errorHtml);
        },

        /**
         * Initialize interactive form fields (date pickers, reference pickers, inline tables)
         * Call this after form is rendered to container
         */
        initFormFields(container, formDef) {
            this.initReferencePickers(container);
            if (formDef) this.initInlineTableHandlers(container, formDef);
        },

        // initInlineTableHandlers, _openMobileRowEditor, _showMobileChildDetail,
        // _rerenderMobileTable are in layer8m-forms-inline.js

        /**
         * Initialize reference picker fields - MATCHES DESKTOP attachReferencePickers() EXACTLY
         */
        initReferencePickers(container) {
            const refInputs = container.querySelectorAll('input.reference-input');

            refInputs.forEach(async input => {
                const registry = window.Layer8MReferenceRegistry || null;
                const config = Layer8ReferenceConfigResolver.resolve(input, registry);
                if (!config) return;

                if (!config.endpoint) {
                    config.endpoint = Layer8MReferencePicker.getEndpointForModel(config.modelName);
                    if (!config.endpoint) {
                        console.warn('No endpoint found for model:', config.modelName);
                        return;
                    }
                }

                // Only attach click handler for editable inputs
                if (!input.disabled) {
                    input.style.cursor = 'pointer';

                    input.addEventListener('click', (e) => {
                        e.stopPropagation();

                        Layer8MReferencePicker.show({
                            endpoint: config.endpoint,
                            modelName: config.modelName,
                            idColumn: config.idColumn,
                            displayColumn: config.displayColumn,
                            displayFormat: config.displayFormat,
                            selectColumns: config.selectColumns,
                            displayLabel: config.displayLabel,
                            baseWhereClause: config.baseWhereClause,
                            title: config.title || `Select ${config.modelName}`,
                            placeholder: config.placeholder,
                            currentValue: input.dataset.refId || null,
                            onChange: (id, displayValue, item) => {
                                if (id === null || id === undefined) {
                                    input.value = '';
                                    delete input.dataset.refId;
                                    delete input.dataset.refItem;
                                } else {
                                    input.value = displayValue || '';
                                    input.dataset.refId = id;
                                    if (item) {
                                        input.dataset.refItem = JSON.stringify(item);
                                    }
                                }
                            }
                        });
                    });
                }

                // Fetch display value for existing ID (matches desktop)
                const refId = input.dataset.refId;
                if (refId && refId !== '' && refId !== 'undefined') {
                    const result = await Layer8MReferencePicker.fetchDisplayValue(config, refId);
                    if (result) {
                        input.value = result.displayValue;
                        if (result.item) {
                            input.dataset.refItem = JSON.stringify(result.item);
                        }
                    }
                }
            });
        },

        wireTabSwitching: function(container) {
            if (!container) return;
            container.addEventListener('click', function(e) {
                var tab = e.target.closest('.mobile-form-tab');
                if (!tab) return;
                var tabId = tab.dataset.tab;
                container.querySelectorAll('.mobile-form-tab').forEach(function(t) { t.classList.remove('active'); });
                container.querySelectorAll('.mobile-form-tab-pane').forEach(function(p) { p.classList.remove('active'); });
                tab.classList.add('active');
                var pane = container.querySelector('.mobile-form-tab-pane[data-pane="' + tabId + '"]');
                if (pane) pane.classList.add('active');
            });
        }
    };

})();
