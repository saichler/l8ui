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
// Layer8 Query Builder — shared, transport-agnostic L8Query string assembly.
// No fetch, no DOM, no auth headers — pure string building only.
//
// Scope note: five places in this codebase independently build L8Query
// strings (Layer8DTable, Layer8DDataSource, Layer8MDataSource, and both
// reference pickers). Two of them — Layer8DTable and Layer8DDataSource — are
// byte-identical in their filter/sort/query-assembly logic, so
// buildColumnFilterConditions() below is a direct, lossless extraction of
// that shared logic. The other three genuinely differ in how they resolve
// filters (single free-text filter vs. per-column filter map) and sort keys,
// so this module does NOT force them into one shape — it only provides
// assembleQuery(), the final "select X from Y where ... limit ... page ...
// sort-by ..." string template, which IS identical across all
// five once each caller has resolved its own where-conditions/sort-clause.
// In particular: Layer8MDataSource's single-filter mode has its own
// hardcoded-`Id`-column fallback that desktop's per-column filter map has no
// equivalent of — that is a genuine behavioral difference, not duplication,
// and is intentionally left in Layer8MDataSource rather than merged here.

(function() {
    'use strict';

    // ── One column's filter → L8Query conditions ────────────────────────────
    //
    // By column type:
    //   enumValues  { 'active': 1 }  the typed / chosen name → its number
    //   enumOptions { 1: 'Active' }  the chosen number as it is
    //   boolean                      true / false
    //   filterable: false            no filter (nothing is sent)
    //   filterNames: () => ({ id: 'Shown name' })
    //                                a column that shows a name but stores an id (a client, a
    //                                package, ...): the typed text is matched against the names
    //                                or ids (anywhere, any case) and the query asks for those ids;
    //                                with no match, the id starting with what was typed
    //   number                       5, >5, >=5, <5, <=5, !=5 (no wildcard: "5*" is an SQL error
    //                                on a number column)
    //   money                        $18, 18.50, >20 ... in cents on <key>.amount (Money)
    //   date / datetime              a day (mm/dd/yyyy, or dd/mm/yyyy when that is the date
    //                                format, or yyyy-mm-dd; 2-digit years are 20xx): that whole
    //                                day; >, >=, <, <= a day
    //   anything else                text starting with what was typed (key=value*)
    //
    // A name filter that matches several ids becomes "k='a' or k='b'"; L8Query reads
    // "x and y and a or b" as x and (y and (a or b)), so that group must come last and there
    // can only be one (brackets are not used: a bracketed group that matches nothing is
    // dropped by the server, returning the other conditions' rows).

    const NAME_MATCH_LIMIT = 40;

    function _op(text) {
        const m = /^\s*(>=|<=|!=|>|<|=)?\s*(.*?)\s*$/.exec(String(text));
        return { op: (m && m[1]) || '=', rest: m ? m[2] : '' };
    }

    function _number(s) {
        const t = String(s).replace(/[,\s]/g, '');
        return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
    }

    function _cents(s) {
        const t = String(s).replace(/[$,\s]/g, '');
        return /^-?\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
    }

    // [start, end) of the typed day in epoch seconds (local time), or null. A time after the
    // day (as a date+time cell shows it: "12/14/2026 10:30 AM") is ignored: the whole day.
    function _day(s) {
        s = String(s).trim().replace(/[\sT,]+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]\.?m\.?)?$/i, '');
        const fmt = (typeof Layer8DConfig !== 'undefined' && Layer8DConfig.getDateFormat)
            ? String(Layer8DConfig.getDateFormat()).toLowerCase() : 'mm/dd/yyyy';
        let y, mo, d, m;
        if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/.exec(s))) {
            const a = +m[1], b = +m[2];
            if (fmt.startsWith('dd')) { d = a; mo = b; } else { mo = a; d = b; }
            y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
        } else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) {
            y = +m[1]; mo = +m[2]; d = +m[3];
        } else {
            return null;
        }
        const start = new Date(y, mo - 1, d);
        if (start.getFullYear() !== y || start.getMonth() !== mo - 1 || start.getDate() !== d) return null;
        const end = new Date(y, mo - 1, d + 1);
        return [Math.floor(start.getTime() / 1000), Math.floor(end.getTime() / 1000)];
    }

    function _quote(v) { return "'" + String(v).replace(/'/g, '') + "'"; }

    /**
     * The L8Query conditions for one column's filter value.
     * @returns {{ conditions: string[], orGroup: (string|null), invalid: boolean }}
     *   conditions are joined with " and "; orGroup (several ids for a name) must go last.
     */
    function columnConditions(column, filterValue, matchEnumValue) {
        const none = { conditions: [], orGroup: null, invalid: false };
        if (!column || filterValue === undefined || filterValue === null || filterValue === '') return none;
        if (column.filterable === false) return none;
        const invalid = { conditions: [], orGroup: null, invalid: true };
        const key = column.filterKey || column.key;
        const value = String(filterValue).trim();
        if (!value) return none;

        if (column.enumValues) {
            const enumValue = matchEnumValue ? matchEnumValue(value, column.enumValues) : null;
            return enumValue === null || enumValue === undefined ? invalid
                : { conditions: [`${key}=${enumValue}`], orGroup: null, invalid: false };
        }
        if (column.enumOptions || column.type === 'boolean') {
            return { conditions: [`${key}=${value}`], orGroup: null, invalid: false };
        }
        if (typeof column.filterNames === 'function') {
            const names = column.filterNames() || {};
            const typed = value.toLowerCase();
            // the name, or the id itself (shown when the name isn't known)
            const ids = Object.keys(names).filter(id => id.indexOf("'") < 0 &&
                (String(names[id] == null ? '' : names[id]).toLowerCase().includes(typed) || id.toLowerCase().includes(typed)));
            // no known name matches: the id as typed (a record whose name isn't known shows its id)
            if (ids.length === 0) return { conditions: [`${key}=${value.replace(/'/g, '')}*`], orGroup: null, invalid: false };
            if (ids.length > NAME_MATCH_LIMIT) return invalid;
            if (ids.length === 1) return { conditions: [`${key}=${_quote(ids[0])}`], orGroup: null, invalid: false };
            return { conditions: [], orGroup: ids.map(id => `${key}=${_quote(id)}`).join(' or '), invalid: false };
        }
        if (column.type === 'number') {
            const { op, rest } = _op(value);
            const n = _number(rest);
            return n === null ? invalid : { conditions: [`${key}${op}${n}`], orGroup: null, invalid: false };
        }
        if (column.type === 'money') {
            const { op, rest } = _op(value);
            const cents = _cents(rest);
            const moneyKey = column.filterKey || `${column.key}.amount`;
            return cents === null ? invalid : { conditions: [`${moneyKey}${op}${cents}`], orGroup: null, invalid: false };
        }
        if (column.type === 'date' || column.type === 'datetime') {
            const { op, rest } = _op(value);
            const day = _day(rest);
            if (!day) return invalid;
            const [start, end] = day;
            switch (op) {
                case '=':  return { conditions: [`${key}>=${start}`, `${key}<${end}`], orGroup: null, invalid: false };
                case '>':  return { conditions: [`${key}>=${end}`], orGroup: null, invalid: false };
                case '>=': return { conditions: [`${key}>=${start}`], orGroup: null, invalid: false };
                case '<':  return { conditions: [`${key}<${start}`], orGroup: null, invalid: false };
                case '<=': return { conditions: [`${key}<${end}`], orGroup: null, invalid: false };
                default:   return invalid;   // != a day needs an "or"
            }
        }
        return { conditions: [`${key}=${value}*`], orGroup: null, invalid: false };
    }

    /**
     * Resolves a per-column filters map (as used by Layer8DTable and
     * Layer8DDataSource) into L8Query condition strings (see columnConditions).
     * A name filter matching several ids is put last; a second such filter is
     * marked invalid (only one "or" group can be read correctly).
     *
     * @param {Object<string,*>} filters - { columnKey: filterValue }
     * @param {Array<Object>} columns - column defs
     * @param {Function} matchEnumValue - e.g. Layer8DUtils.matchEnumValue / Layer8MUtils.matchEnumValue
     * @returns {{ conditions: string[], invalidFilters: string[] }}
     */
    function buildColumnFilterConditions(filters, columns, matchEnumValue) {
        const conditions = [];
        const invalidFilters = [];
        let orGroup = null;

        for (const [columnKey, filterValue] of Object.entries(filters || {})) {
            if (!filterValue) continue;
            const column = (columns || []).find(c => c.key === columnKey);
            if (!column) continue;
            const r = columnConditions(column, filterValue, matchEnumValue);
            if (r.invalid) { invalidFilters.push(columnKey); continue; }
            conditions.push(...r.conditions);
            if (r.orGroup) {
                if (orGroup) invalidFilters.push(columnKey);
                else orGroup = r.orGroup;
            }
        }
        if (orGroup) conditions.push(orGroup);
        return { conditions, invalidFilters };
    }

    /**
     * Assembles the final L8Query string. All pieces are pre-resolved by the
     * caller — this function only concatenates them in the fixed order every
     * existing query-builder in this codebase already follows.
     *
     * @param {Object} parts
     * @param {string} parts.modelName
     * @param {string} parts.selectClause - '*' or a pre-joined column list
     * @param {string[]} [parts.whereConditions] - already-resolved condition strings
     * @param {number} parts.pageSize
     * @param {number} parts.pageIndex - 0-based
     * @param {string} [parts.sortClause] - pre-resolved sort key, WITHOUT the
     *   'sort-by ' prefix or ' descending' suffix (pass '' to omit sorting)
     * @param {boolean} [parts.sortDescending]
     * @returns {string}  (live registration is not part of the text: it travels
     *   as fields of the query body, see Layer8DWebSocket.registerQuery)
     */
    function assembleQuery(parts) {
        let query = `select ${parts.selectClause} from ${parts.modelName}`;

        if (parts.whereConditions && parts.whereConditions.length > 0) {
            query += ` where ${parts.whereConditions.join(' and ')}`;
        }

        query += ` limit ${parts.pageSize} page ${parts.pageIndex}`;

        if (parts.sortClause) {
            const desc = parts.sortDescending ? ' descending' : '';
            query += ` sort-by ${parts.sortClause}${desc}`;
        }

        return query;
    }

    /**
     * Resolves the total-item count for a fetched page, honoring the rule
     * that the server only computes aggregate metadata (key counts) on the
     * first page — later pages must reuse the previously-cached total
     * instead of overwriting it with the absent/zero metadata a later page
     * returns. This exact guard has independently regressed 4 times across
     * this codebase's history (see layer8d-table-pagination-metadata.md) —
     * every fetchData() that reads `metadata.keyCount.counts` should resolve
     * its total through this one function rather than re-deriving the guard.
     *
     * @param {boolean} isFirstPage - true when this fetch is for the first page
     *   (callers use different first-page conventions: page === 1 for
     *   Layer8DTable/Layer8DDataSource/Layer8MDataSource, page === 0 for the
     *   reference pickers — resolve that before calling this function)
     * @param {Object} [responseMetadata] - the raw `metadata` field from the response
     * @param {number} cachedTotal - the previously known total (0 if none yet)
     * @returns {number}
     */
    function resolvePageTotal(isFirstPage, responseMetadata, cachedTotal) {
        if (isFirstPage && responseMetadata?.keyCount?.counts) {
            return responseMetadata.keyCount.counts.Total || 0;
        }
        return cachedTotal || 0;
    }

    window.Layer8QueryBuilder = {
        buildColumnFilterConditions,
        columnConditions,
        assembleQuery,
        resolvePageTotal
    };

})();
