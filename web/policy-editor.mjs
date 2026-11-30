/** Mount the replaceable, owner-local Consumer Policy editor. */
/** @param {{container:HTMLElement;document:Document;operations:readonly {code:string;description:string}[];
 * operationNotes?:Record<string,string>;listPolicies:()=>any[];confirmRemoval?:(context:any)=>boolean;removePolicy?:(context:any)=>Promise<void>;
 * savePolicy:(input:{context:any;expected:string[];codes:string[]})=>Promise<{status:'saved';operationCodes:readonly string[]}|{status:'cancelled'}>}} options
 * @returns {{ready:Promise<{available:boolean;selected:any}>;refresh:(options?:{selectFirst?:boolean;preserveStaged?:boolean})=>Promise<{available:boolean;selected:any}>}} */
export function mountPolicyEditor({container, document, operations, operationNotes = {}, listPolicies, confirmRemoval, removePolicy, savePolicy}) {
    container.replaceChildren();
    const root = document.createElement('section');
    root.setAttribute('aria-label', 'Consumer Access Policy editor');
    root.className = 'pde-policy-editor';
    const title = document.createElement('h2');
    title.id = 'pde-policy-editor-title';
    title.textContent = 'Consumer Policies';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const form = document.createElement('form');
    const consumerLabel = document.createElement('label');
    consumerLabel.textContent = 'Consumer relationship';
    const consumerSelect = document.createElement('select');
    consumerLabel.append(consumerSelect);
    const provenance = document.createElement('dl');
    const technicalDetails = document.createElement('details');
    const technicalSummary = document.createElement('summary');
    technicalSummary.textContent = 'Inspect technical relationship identifiers and Operation codes';
    const technicalProvenance = document.createElement('dl');
    const technicalOperations = document.createElement('ul');
    technicalDetails.append(technicalSummary, technicalProvenance, technicalOperations);
    const currentHeading = document.createElement('h3');
    currentHeading.textContent = 'Current saved Policy';
    const currentList = document.createElement('ul');
    currentList.className = 'pde-policy-current';
    const stagedHeading = document.createElement('h3');
    stagedHeading.textContent = 'Staged edits';
    const stagedList = document.createElement('ul');
    const operationsHeading = document.createElement('h3');
    operationsHeading.textContent = 'Available Operations';
    const operationList = document.createElement('ul');
    const buttons = document.createElement('div');
    const all = document.createElement('button');
    all.type = 'button';
    all.textContent = 'Select all Operations for this Consumer';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = 'Clear all for this Consumer';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove local Consumer relationship';
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Confirm and save Policy';
    buttons.append(all, clear, remove, save);
    form.append(consumerLabel, provenance, technicalDetails, currentHeading, currentList, operationsHeading, operationList, buttons, stagedHeading, stagedList);
    root.append(title, status, form);
    container.append(root);

    /** @type {any[]} */ let records = [];
    /** @type {any|null} */ let selected = null;
    /** @type {string[]} */ let staged = [];
    let stateAvailable = false;
    let saving = false;
    /** @param {any} record */
    const contextKey = record => JSON.stringify([record.context.gate, record.context.account,
        record.context.consumer, record.context.office, record.context.desk]);
    /** @param {HTMLElement} parent @param {string} label @param {string} value */
    const addDetail = (parent, label, value) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value;
        parent.append(term, description);
    };
    /** @param {string[]} codes @param {HTMLElement} list */
    const renderCodes = (codes, list) => {
        list.replaceChildren();
        const selectedOperations = operations.filter(operation => codes.includes(operation.code));
        if (!selectedOperations.length) {
            const item = document.createElement('li');
            item.textContent = 'No Operations are allowed.';
            list.append(item);
        }
        for (const operation of selectedOperations) {
            const item = document.createElement('li');
            item.textContent = operation.description;
            const note = operationNotes[operation.code];
            if (note) item.append(document.createTextNode(` ${note}`));
            list.append(item);
        }
    };
    /** @param {string[]} left @param {string[]} right */
    const sameCodes = (left, right) => {
        const a = [...left].sort();
        const b = [...right].sort();
        return a.length === b.length && a.every((code, index) => code === b[index]);
    };
    /** @type {Map<string,HTMLInputElement>} */ const checkboxes = new Map();
    for (const operation of operations) {
        const item = document.createElement('li');
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = operation.code;
        checkbox.addEventListener('change', () => {
            staged = checkbox.checked ? [...staged, operation.code] : staged.filter(code => code !== operation.code);
            staged.sort();
            status.textContent = 'Edits are staged locally and have not been saved.';
            render();
        });
        label.append(checkbox, document.createTextNode(` ${operation.description}`));
        const note = operationNotes[operation.code];
        if (note) label.append(document.createTextNode(` ${note}`));
        item.append(label);
        operationList.append(item);
        checkboxes.set(operation.code, checkbox);
    }
    const render = () => {
        consumerSelect.replaceChildren();
        provenance.replaceChildren();
        technicalProvenance.replaceChildren();
        technicalOperations.replaceChildren();
        records.forEach((record, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            const office = record.officeLabel && record.officeLabel !== record.context.desk
                ? record.officeLabel : `Office relationship ${index + 1}`;
            const consumer = record.consumerLabel || `Consumer relationship ${index + 1}`;
            option.textContent = `${consumer} · ${office}`;
            option.selected = record === selected;
            consumerSelect.append(option);
        });
        if (!selected && records.length) {
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Choose a Consumer relationship';
            placeholder.selected = true;
            consumerSelect.prepend(placeholder);
        }
        consumerSelect.disabled = !stateAvailable || saving || records.length === 0;
        const available = Boolean(selected) && stateAvailable && !saving;
        all.disabled = !available;
        clear.disabled = !available;
        remove.disabled = !available || typeof confirmRemoval !== 'function' || typeof removePolicy !== 'function';
        save.disabled = !available || staged.length === selected?.policy.length && staged.every(code => selected.policy.includes(code));
        for (const [code, checkbox] of checkboxes) {
            checkbox.checked = staged.includes(code);
            checkbox.disabled = !available;
        }
        if (!selected) {
            form.hidden = records.length === 0;
            technicalDetails.hidden = true;
            currentList.replaceChildren();
            stagedList.replaceChildren();
            return;
        }
        form.hidden = false;
        technicalDetails.hidden = false;
        const selectedIndex = records.indexOf(selected);
        const office = selected.officeLabel && selected.officeLabel !== selected.context.desk
            ? selected.officeLabel : `Office relationship ${selectedIndex + 1}`;
        const consumer = selected.consumerLabel || `Consumer relationship ${selectedIndex + 1}`;
        addDetail(provenance, 'Consumer', consumer);
        addDetail(provenance, 'Office', office);
        addDetail(provenance, 'Gate Consent', selected.gateOAuthStatus);
        addDetail(technicalProvenance, 'Gate', selected.context.gate);
        addDetail(technicalProvenance, 'Account', selected.context.account);
        addDetail(technicalProvenance, 'Consumer', selected.context.consumer);
        addDetail(technicalProvenance, 'Office', selected.context.office);
        addDetail(technicalProvenance, 'Desk route', selected.context.desk);
        for (const operation of operations) {
            const item = document.createElement('li');
            item.textContent = `${operation.code}: ${operation.description}`;
            technicalOperations.append(item);
        }
        if (stateAvailable) renderCodes(selected.policy, currentList);
        else {
            const unavailable = document.createElement('li');
            unavailable.textContent = 'Current saved Policy is unavailable.';
            currentList.replaceChildren(unavailable);
        }
        renderCodes(staged, stagedList);
    };
    const refresh = async ({selectFirst = true, preserveStaged = false} = {}) => {
        const previousKey = selected ? contextKey(selected) : null;
        const previousDraft = [...staged];
        const keepDraft = (preserveStaged || !stateAvailable) && selected && !sameCodes(staged, selected.policy);
        try {
            records = listPolicies();
            stateAvailable = true;
            selected = records.find(record => contextKey(record) === previousKey) ?? (previousKey ? null : selectFirst ? records[0] : null);
            staged = selected ? keepDraft && contextKey(selected) === previousKey ? previousDraft : [...selected.policy] : previousDraft;
            status.textContent = selected ? 'Local Consumer relationships refreshed.'
                : records.length ? 'The previous Consumer relationship is unavailable. Choose a Consumer to continue.'
                    : 'No local Consumer relationships are available.';
        } catch {
            stateAvailable = false;
            status.textContent = 'Policy state is unavailable from the active Desk Runtime Owner.';
        }
        render();
        return {available:stateAvailable, selected};
    };
    consumerSelect.addEventListener('change', () => {
        selected = consumerSelect.value === '' ? null : records[Number(consumerSelect.value)] ?? null;
        staged = selected ? [...selected.policy] : [];
        status.textContent = selected ? 'Review the selected Consumer Policy and Operations before saving.'
            : 'Choose a Consumer relationship Access to review its Policy.';
        render();
    });
    all.addEventListener('click', () => {
        staged = operations.map(operation => operation.code).sort();
        status.textContent = 'All Operations for this Consumer are staged locally and have not been saved.';
        render();
    });
    clear.addEventListener('click', () => {
        staged = [];
        status.textContent = 'No Operations for this Consumer are staged locally and have not been saved.';
        render();
    });
    remove.addEventListener('click', async () => {
        if (!selected || !stateAvailable || saving || typeof removePolicy !== 'function' ||
            typeof confirmRemoval !== 'function' || !confirmRemoval(selected.context)) return;
        const target=selected;
        saving=true;
        status.textContent='Removing the local Consumer relationship…';
        render();
        try {
            await removePolicy(target.context);
            await refresh({selectFirst:false});
            status.textContent='Consumer relationship removed locally. Gate may still retain its authority.';
        } catch {
            await refresh({selectFirst:false,preserveStaged:true});
            status.textContent='Local removal failed or is unconfirmed. Review the current Consumer list before retrying.';
        } finally {
            saving=false;
            render();
        }
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!selected || !stateAvailable || saving) return;
        const submitted = [...staged].sort();
        const target = selected;
        saving = true;
        status.textContent = 'Saving through the active Desk Runtime Owner…';
        render();
        try {
            const result = await savePolicy({context:target.context, expected:[...target.policy], codes:submitted});
            if (result.status === 'cancelled') {
                status.textContent = 'Save cancelled. The staged edits remain unsaved.';
                return;
            }
            const savedRecord = {...target, policy:[...result.operationCodes]};
            records = records.map(record => contextKey(record) === contextKey(target) ? savedRecord : record);
            selected = savedRecord;
            staged = [...result.operationCodes];
            status.textContent = 'Policy saved by the Desk Runtime Owner.';
        } catch {
            const observed = await refresh({selectFirst:false, preserveStaged:true});
            if (!observed.available) {
                status.textContent = 'Save result is unknown. Policy state is unavailable; the staged edits remain local and were not retried.';
            } else {
                const current = records.find(record => contextKey(record) === contextKey(target));
                if (!current) {
                    status.textContent = 'The selected Consumer is no longer available. Its staged edits remain isolated; choose another Consumer deliberately.';
                } else if (sameCodes(current.policy, submitted)) {
                    status.textContent = 'Save result is unconfirmed. The current Policy matches the staged edits; review the state before any deliberate retry.';
                } else if (!sameCodes(current.policy, target.policy)) {
                    status.textContent = 'The selected Policy changed while saving. Current state is shown; the submitted edits remain staged for review before any deliberate retry.';
                } else {
                    status.textContent = 'Save failed. The current Policy is unchanged; the staged edits remain available for a deliberate retry.';
                }
            }
        } finally {
            saving = false;
            render();
        }
    });
    const ready = refresh();
    return Object.freeze({ready, refresh});
}
