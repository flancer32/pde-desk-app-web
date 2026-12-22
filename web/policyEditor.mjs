// @ts-check
import {formatTime} from './formatTime.mjs';
/** @namespace Pde_Desk_Web_Browser_policyEditor @description Mounts the owner-local Policy editor. */

/** Mount the replaceable, owner-local Consumer Policy editor. */
/** @param {{container:HTMLElement;document:Document;operations:readonly {code:string;description:string;purpose?:string;inputSchema?:any;outputSchema?:any;label?:string;group?:string;effect?:string}[];
 * operationNotes?:Record<string,string>;scopeDescription?:string;effectsDescription?:string;reviewWarning?:string;groupOperations?:boolean;
 * listPolicies:()=>any[];confirmRemoval?:(context:any)=>boolean;removePolicy?:(context:any)=>Promise<void>;
 * savePolicy:(input:{record:any;context:any;expected:string[];codes:string[]})=>Promise<{status:'saved';operationCodes:readonly string[]}|{status:'cancelled'}>}} options
 * @returns {{ready:Promise<{available:boolean;selected:any}>;refresh:(options?:{selectFirst?:boolean;preserveStaged?:boolean;resetSelection?:boolean})=>Promise<{available:boolean;selected:any}>;prepareTargetChange:()=>boolean;hasUnsavedChanges:()=>boolean}} */
export function mountPolicyEditor({container, document, operations, operationNotes = {}, groupOperations = false,
    scopeDescription = 'This Policy controls which Operations the selected Consumer relationship can use.',
    effectsDescription = 'Operation descriptions and listed effects help explain what access allows.',
    reviewWarning = 'Review the listed changes and effects before saving this Consumer Policy.',
    listPolicies, confirmRemoval, removePolicy, savePolicy}) {
    container.replaceChildren();
    const root = document.createElement('section');
    root.setAttribute('aria-label', 'Policy editor');
    root.className = 'pde-policy-editor';
    const title = document.createElement('h2');
    title.id = 'pde-policy-editor-title';
    title.textContent = 'Policy';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.className='pde-policy-live-status';
    const form = document.createElement('form');
    const consumerLabel = document.createElement('label');
    consumerLabel.textContent = 'Policy';
    const consumerSelect = document.createElement('select');
    consumerLabel.append(consumerSelect);
    const provenance = document.createElement('dl');
    provenance.className='pde-policy-provenance';
    const technicalDetails = document.createElement('details');
    technicalDetails.className='pde-policy-technical';
    const technicalSummary = document.createElement('summary');
    technicalSummary.textContent = 'Operation and relationship details';
    const technicalProvenance = document.createElement('dl');
    const technicalOperations = document.createElement('ul');
    const scope = document.createElement('p');
    scope.textContent = scopeDescription;
    const effects = document.createElement('p');
    effects.textContent = effectsDescription;
    technicalDetails.append(technicalSummary, scope, effects, provenance, technicalProvenance, technicalOperations);
    const catalogue = document.createElement('section'); catalogue.className='pde-policy-catalogue';
    const catalogueHeading=document.createElement('h3');catalogueHeading.textContent='Operations';
    const catalogueCount=document.createElement('span');catalogueCount.className='pde-policy-count';
    const catalogueTitle=document.createElement('div');catalogueTitle.className='pde-policy-catalogue-title';catalogueTitle.append(catalogueHeading,catalogueCount);
    const catalogueBar=document.createElement('div');catalogueBar.className='pde-policy-catalogue-bar';
    const searchLabel=document.createElement('label');searchLabel.className='pde-policy-search-label';
    const search=document.createElement('input');search.type='search';search.placeholder='Search operations';search.setAttribute('aria-label','Search operations');searchLabel.append(search);
    const collapse=document.createElement('button');collapse.type='button';collapse.className='pde-policy-collapse';collapse.textContent='⇵';collapse.setAttribute('aria-label','Collapse all groups and return to operations list');collapse.title='Collapse all groups';
    const groupList=document.createElement('div');groupList.className='pde-policy-groups';
    const bulkBar=document.createElement('div');bulkBar.className='pde-policy-bulk';
    const saved = document.createElement('p'); saved.setAttribute('role','status');
    const buttons = document.createElement('div');
    buttons.className='pde-policy-actions';
    const all = document.createElement('button');
    all.type = 'button';
    all.textContent = 'Allow all';
    const cancelDraft=document.createElement('button');cancelDraft.type='button';cancelDraft.textContent='Cancel';cancelDraft.className='pde-policy-cancel-draft';
    const readOnly = document.createElement('button'); readOnly.type='button'; readOnly.textContent='Read only';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = 'Deny all';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove local Consumer relationship';
    const review = document.createElement('button'); review.type='button'; review.textContent='Review changes';
    buttons.append(cancelDraft,review);
    const reviewPanel=document.createElement('section'); reviewPanel.className='pde-policy-review'; reviewPanel.hidden=true;
    reviewPanel.setAttribute('tabindex','-1');
    const reviewHeading=document.createElement('h3'); reviewHeading.textContent='Review changes';
    const reviewTarget=document.createElement('p'); reviewTarget.className='pde-policy-review-target';
    const reviewList=document.createElement('ul');
    const reviewWarningElement=document.createElement('p'); reviewWarningElement.textContent=reviewWarning;
    const save=document.createElement('button'); save.type='button'; save.textContent='Save changes';
    const cancel=document.createElement('button'); cancel.type='button'; cancel.textContent='Cancel';
    const reviewActions=document.createElement('div');reviewActions.className='pde-policy-review-actions';reviewActions.append(cancel,save);
    reviewPanel.append(reviewHeading,reviewTarget,reviewList,reviewWarningElement,reviewActions);
    const administration=document.createElement('details'); administration.className='pde-policy-administration';
    const administrationSummary=document.createElement('summary'); administrationSummary.textContent='Relationship details';
    const relationshipRecoveryNote=document.createElement('p');
    relationshipRecoveryNote.textContent='Removing this local relationship is separate from changing its Policy. To deny Operations and keep the relationship, use Deny all. A later valid Gate-admitted request can recreate the local relationship using the current Default Policy.';
    administration.append(administrationSummary,relationshipRecoveryNote,remove);
    catalogueBar.append(searchLabel,collapse);
    catalogue.append(catalogueBar,catalogueTitle,bulkBar,groupList);
    form.append(consumerLabel, catalogue, buttons, saved, reviewPanel, technicalDetails, administration);
    root.append(status, form);
    const operationDialog=document.createElement('dialog');operationDialog.className='pde-policy-operation-dialog';
    operationDialog.setAttribute('aria-labelledby','pde-policy-operation-dialog-heading');
    const dialogHeader=document.createElement('header');dialogHeader.className='pde-policy-operation-dialog-header';
    const dialogHeading=document.createElement('h2');dialogHeading.id='pde-policy-operation-dialog-heading';dialogHeading.textContent='Operation details';
    const dialogClose=document.createElement('button');dialogClose.type='button';dialogClose.className='pde-policy-operation-dialog-close';dialogClose.textContent='Close';
    dialogClose.setAttribute('aria-label','Close Operation details');
    const dialogTitle=document.createElement('p');dialogTitle.className='pde-policy-operation-dialog-title';
    const dialogCode=document.createElement('code');
    const dialogDetails=document.createElement('dl');
    dialogHeader.append(dialogHeading,dialogClose);operationDialog.append(dialogHeader,dialogTitle,dialogCode,dialogDetails);
    root.append(operationDialog);
    container.append(root);

    /** @type {any[]} */ let records = [];
    /** @type {any|null} */ let selected = null;
    /** @type {string[]} */ let staged = [];
    let stateAvailable = false;
    let saving = false;
    let reviewChanged = false;
    /** @type {{targetKey:string;record:any;context:any;expected:readonly string[];codes:readonly string[]}|null} */ let reviewed = null;
    /** @param {any} record */
    const contextKey = record => record.kind==='default' ? JSON.stringify([record.context.deskId,'default',record.context.office]) : JSON.stringify([record.context.deskId, record.context.gate, record.context.account,
        record.context.consumer, record.context.office, record.context.desk]);
    /** @param {HTMLElement} parent @param {string} label @param {string} value */
    const addDetail = (parent, label, value) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value;
        parent.append(term, description);
    };
    /** @param {any} operation */
    const openOperationDetails = operation => {
        dialogTitle.textContent=operation.label||operation.code;
        dialogCode.textContent=operation.code;
        dialogDetails.replaceChildren();
        addDetail(dialogDetails,'Classification',classification(operation));
        addDetail(dialogDetails,'Purpose',operation.purpose||operation.description||'No description supplied.');
        addDetail(dialogDetails,'Effects',operation.effect||operationNotes[operation.code]||'No effect description supplied.');
        addDetail(dialogDetails,'Inputs',operation.inputSchema?JSON.stringify(operation.inputSchema):'No input schema declared.');
        addDetail(dialogDetails,'Outputs',operation.outputSchema?JSON.stringify(operation.outputSchema):'No output schema declared.');
        if(typeof operationDialog.showModal==='function')operationDialog.showModal();
        else {operationDialog.open=true;operationDialog.setAttribute('open','');}
    };
    dialogClose.addEventListener('click',()=>{
        if(typeof operationDialog.close==='function')operationDialog.close();
        else {operationDialog.open=false;operationDialog.removeAttribute?.('open');}
    });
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
    /** @param {readonly string[]} left @param {readonly string[]} right */
    const sameCodes = (left, right) => {
        const a = [...left].sort();
        const b = [...right].sort();
        return a.length === b.length && a.every((code, index) => code === b[index]);
    };
    /** @param {any} value */
    const snapshot = value => {
        const copy = JSON.parse(JSON.stringify(value));
        const freeze = /** @param {any} item */ item => {
            if (item && typeof item === 'object' && !Object.isFrozen(item)) {
                for (const child of Object.values(item)) freeze(child);
                Object.freeze(item);
            }
            return item;
        };
        return freeze(copy);
    };
    const invalidateReview = () => {
        reviewed = null;
        reviewChanged = false;
        reviewPanel.hidden = true;
    };
    /** @type {Map<string,HTMLInputElement>} */ const checkboxes = new Map();
    const grouped = Boolean(groupOperations);
    let flatReadInitiallyOpen=!grouped;
    let searchAutoExpand=true;
    /** @param {{code:string;label?:string}} operation */
    const labelFor = operation => operation.label || operation.code.replaceAll('_', ' ').replace(/\b\w/gu, (/** @type {string} */ letter) => letter.toUpperCase());
    /** @param {any} record @param {number} index */
    const officeLabelFor=(record,index)=>{
        if(record.officeDisplayName)return record.officeDisplayName;
        if(record.officeName)return record.officeName;
        const names=[...new Set((record.officeNames??[]).map((/** @type {any} */ item)=>item.officeName??item.officeCode).filter((/** @type {any} */ value)=>typeof value==='string'))];
        return names.length>1?`Office ${index+1}`:names.length===1?names[0]:`Office name pending metadata · ${index+1}`;
    };
    /** @param {any} record @param {number} index */
    const duplicateContextFor=(record,index)=>{
        if(record.kind==='default')return '';
        const matches=records.map((candidate,candidateIndex)=>({candidate,candidateIndex})).filter(({candidate})=>candidate.kind!=='default'&&
            candidate.consumerName===record.consumerName&&candidate.context.office===record.context.office);
        if(matches.length<2)return '';
        const gatePeers=matches.filter(({candidate})=>candidate.context.gate===record.context.gate);
        const accounts=[...new Set(gatePeers.map(({candidate})=>candidate.context.account))];
        return [record.gateLabel?`Gate ${record.gateLabel}`:'',accounts.length>1?`Account relationship ${accounts.indexOf(record.context.account)+1}`:'',
            `Consumer relationship ${matches.findIndex(({candidate})=>contextKey(candidate)===contextKey(record))+1||index+1}`].filter(Boolean).join(' · ');
    };
    /** @param {any} record @param {number} index */
    const policyTargetLabel=(record,index)=>record.kind==='default'?`Default policy · ${officeLabelFor(record,index)}`
        :`${record.consumerName||`Consumer name pending metadata · ${index+1}`}${duplicateContextFor(record,index)?` · ${duplicateContextFor(record,index)}`:''} · ${officeLabelFor(record,index)}`;
    /** @param {any} value */
    const observedAtLabel=value=>{
        return (typeof value==='string'||(Number.isSafeInteger(value)&&value>=0))?formatTime(value):'unavailable';
    };
    /** @param {any} metadata */
    const metadataObservationLabel=metadata=>metadata?`Last observed from ${metadata.source||'source unavailable'} at ${observedAtLabel(metadata.observedAt)}`:'No cached metadata';
    const operationGroup = (/** @type {any} */ operation) => operation.code.includes('.') ? operation.code.slice(0,operation.code.indexOf('.')) : 'Other';
    const classification = (/** @type {any} */ operation) => operation.group==='read'?'Read':operation.group==='write'?'Write':'Unknown';
    const toggleCodes = (/** @type {string[]} */ codes) => {
        const allSelected=codes.length>0&&codes.every(code=>staged.includes(code));
        staged=(allSelected?staged.filter(code=>!codes.includes(code)):[...staged,...codes]).filter((code,index,all)=>all.indexOf(code)===index).sort();
        invalidateReview();status.textContent='Edits are staged locally and have not been saved.';render();
    };
    const matchesSearch = (/** @type {any} */ operation) => {
        const query=search.value.trim().toLocaleLowerCase();
        return !query||`${operation.code} ${operation.label??''} ${operation.description??''}`.toLocaleLowerCase().includes(query);
    };
    /** @type {Set<string>} */ const expandedGroups=new Set();
    const render = () => {
        consumerSelect.replaceChildren();
        provenance.replaceChildren();
        technicalProvenance.replaceChildren();
        technicalOperations.replaceChildren();
        records.forEach((record, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            const office = officeLabelFor(record,index);
            option.textContent = record.kind==='default' ? 'Default policy'
                : `${record.consumerName||`Consumer name pending metadata · ${index+1}`}${duplicateContextFor(record,index)?` · ${duplicateContextFor(record,index)}`:''}`;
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
        review.disabled = !available;
        cancelDraft.disabled=!available||sameCodes(staged,selected?.policy??[]);
        all.disabled = !available;
        readOnly.disabled = !available;
        clear.disabled = !available;
        remove.disabled = !available || selected?.kind==='default' || typeof confirmRemoval !== 'function' || typeof removePolicy !== 'function';
        save.disabled = !available || !reviewChanged;
        for (const [code, checkbox] of checkboxes) {
            checkbox.checked = staged.includes(code);
            checkbox.disabled = !available;
        }
        catalogue.hidden=!selected;
        collapse.disabled=!available;
        const allowedCount=staged.filter(code=>operations.some(operation=>operation.code===code)).length;
        const savedPolicyCodes=/** @type {string[]} */ (selected?.policy??[]);
        const unavailableSaved=savedPolicyCodes.filter((/** @type {string} */ code)=>!operations.some(operation=>operation.code===code));
        catalogueCount.textContent=`${allowedCount} / ${operations.length} allowed${unavailableSaved.length?` · ${unavailableSaved.length} unavailable saved`:''}`;
        all.disabled=!available;readOnly.disabled=!available;clear.disabled=!available;
        groupList.replaceChildren();bulkBar.replaceChildren(all,readOnly,clear);
        const query=search.value.trim();
        /** @param {readonly any[]} items @param {HTMLElement} list */
        const appendOperationRows=(items,list)=>{
            for(const operation of items){
                let checkbox=checkboxes.get(operation.code);
                if(!checkbox){
                    const created=document.createElement('input');created.type='checkbox';created.value=operation.code;
                    created.setAttribute('aria-label',`Allow ${operation.code}`);
                    created.addEventListener('change',()=>{staged=created.checked?[...staged,operation.code]:staged.filter(code=>code!==operation.code);staged.sort();invalidateReview();status.textContent='Edits are staged locally and have not been saved.';render();});
                    checkboxes.set(operation.code,created);checkbox=created;
                }
                const rowCheckbox=checkbox;rowCheckbox.checked=staged.includes(operation.code);rowCheckbox.disabled=!available;
                const item=document.createElement('li');item.className='pde-policy-operation';
                const label=document.createElement('label');const primary=document.createElement('strong');
                primary.textContent=grouped&&operation.code.includes('.')?operation.code.slice(operation.code.indexOf('.')+1):operation.code;
                label.append(rowCheckbox,primary);
                const row=document.createElement('div');row.className='pde-policy-operation-row';row.append(label);
                if(typeof operation.label==='string'&&operation.label.trim()){
                    const title=document.createElement('span');title.className='pde-policy-operation-title';title.textContent=operation.label;row.append(title);
                }
                const info=document.createElement('button');info.type='button';info.className='pde-policy-operation-info';info.textContent='ⓘ';
                info.setAttribute('aria-label',`Details for ${operation.code}`);info.title='Operation details';info.disabled=!available;
                info.addEventListener('click',()=>openOperationDetails(operation));
                row.append(info);item.append(row);list.append(item);
            }
        };
        /** @param {string} name @param {any[]} allItems @param {string} key @param {string} className @param {(detail:HTMLElement,items:any[])=>void} appendChildren @param {string} ariaLabel */
        const appendGroup=(name,allItems,key,className,appendChildren,ariaLabel)=>{
            const filtered=allItems.filter(matchesSearch);if(!filtered.length)return null;
            const codes=/** @type {string[]} */ (allItems.map((/** @type {any} */ operation)=>operation.code));
            const selectedCount=codes.filter((/** @type {string} */ code)=>staged.includes(code)).length;
            const detail=document.createElement('details');detail.className=className;
            detail.open=Boolean(query&&searchAutoExpand)||expandedGroups.has(key)||(!grouped&&flatReadInitiallyOpen&&name==='Read');
            detail.addEventListener('toggle',()=>{
                if(detail.open)expandedGroups.add(key);else expandedGroups.delete(key);
                if(!grouped&&name==='Read'&&!query)flatReadInitiallyOpen=detail.open;
            });
            const summary=document.createElement('summary');
            const groupToggle=document.createElement('button');groupToggle.type='button';groupToggle.className='pde-policy-group-toggle';groupToggle.setAttribute('role','checkbox');
            groupToggle.setAttribute('aria-label',ariaLabel);
            groupToggle.setAttribute('aria-checked',selectedCount===0?'false':selectedCount===codes.length?'true':'mixed');
            groupToggle.textContent=selectedCount===0?'☐':selectedCount===codes.length?'☑':'◩';groupToggle.disabled=!available;
            groupToggle.addEventListener('click',(/** @type {any} */ event)=>{event.stopPropagation?.();toggleCodes(codes);});
            const summaryName=document.createElement('span');summaryName.textContent=name;
            const summaryCount=document.createElement('span');summaryCount.className='pde-policy-group-count';summaryCount.textContent=`${selectedCount} / ${codes.length}`;
            summary.append(groupToggle,summaryName,summaryCount);detail.append(summary);appendChildren(detail,filtered);
            return detail;
        };
        /** @param {any[]} items @param {string} keyPrefix @param {HTMLElement} parent @param {string} [serviceName] */
        const appendClassificationGroups=(items,keyPrefix,parent,serviceName='')=>{
            /** @type {Map<string,any[]>} */ const classes=new Map([['Read',[]],['Write',[]],['Unknown',[]]]);
            for(const operation of items)classes.get(classification(operation))?.push(operation);
            for(const [kind,allItems] of classes){
                const nested=appendGroup(kind,allItems,`${keyPrefix}::${kind}`,'pde-policy-classification-group',(details,filtered)=>{
                    const list=document.createElement('ul');appendOperationRows(filtered,list);details.append(list);
                },serviceName?`Allow all ${kind} Operations in ${serviceName}`:`Allow all ${kind} Operations`);
                if(nested)parent.append(nested);
            }
        };
        if(grouped){
            /** @type {Map<string,any[]>} */ const services=new Map();
            for(const operation of operations){const name=operationGroup(operation);const items=services.get(name)??[];items.push(operation);services.set(name,items);}
            for(const [name,allItems] of services){
                const service=appendGroup(name,allItems,`service:${name}`,'pde-policy-service-group',(details,filtered)=>{
                    const subgroups=document.createElement('div');subgroups.className='pde-policy-subgroups';
                    appendClassificationGroups(allItems,`service:${name}`,subgroups,name);details.append(subgroups);
                },`Allow all Operations in ${name}`);
                if(service)groupList.append(service);
            }
        }else{
            /** @type {Map<string,any[]>} */ const flatGroups=new Map([['Read',[]],['Write',[]],['Unknown',[]]]);
            for(const operation of operations)flatGroups.get(classification(operation))?.push(operation);
            for(const [name,allItems] of flatGroups){
                const group=appendGroup(name,allItems,`flat:${name}`,'pde-policy-operation-group',(details,filtered)=>{
                    const list=document.createElement('ul');appendOperationRows(filtered,list);details.append(list);
                },`Allow all ${name} Operations`);
                if(group)groupList.append(group);
            }
        }
        const unavailableCodes=[...new Set([...unavailableSaved,...staged.filter(code=>!operations.some(operation=>operation.code===code))])].sort();
        if(unavailableCodes.length){
            const unavailable=document.createElement('details');unavailable.className='pde-policy-unavailable';
            const unavailableSummary=document.createElement('summary');unavailableSummary.textContent=`Unavailable saved Operations (${unavailableSaved.length})`;
            const unavailableList=document.createElement('ul');
            for(const code of unavailableCodes){
                const item=document.createElement('li');const exact=document.createElement('code');exact.textContent=code;
                const savedPolicy=selected?.policy.includes(code)??false,stagedPolicy=staged.includes(code);
                const state=savedPolicy&&stagedPolicy?' — saved and retained; not in the current catalogue.'
                    :savedPolicy?' — saved access remains active; staged to deny.'
                        :' — staged only; not in the current catalogue.';
                item.append(exact,document.createTextNode(state));unavailableList.append(item);
            }
            unavailable.append(unavailableSummary,unavailableList);groupList.append(unavailable);
        }
        const empty=document.createElement('p');empty.className='pde-policy-empty';empty.textContent=query?'No Operations match this search.':'No Operations are available.';
        empty.hidden=operations.some(matchesSearch);groupList.append(empty);
        if (!selected) {
            form.hidden = records.length === 0;
            technicalDetails.hidden = true;
            saved.textContent = 'Saved: unavailable.';
            reviewPanel.hidden = true;
            return;
        }
        form.hidden = false;
        technicalDetails.hidden = false;
        const selectedIndex = records.indexOf(selected);
        const office = selected.officeName || `Office name pending metadata · ${selectedIndex + 1}`;
        scope.textContent=selected.kind==='default'
            ? 'Default policy initializes new Consumer Policies. Existing Consumer Policies remain unchanged.'
            : scopeDescription;
        if(selected.kind==='default') addDetail(provenance, 'Policy', 'Default policy');
        else addDetail(provenance, 'Consumer', selected.consumerName || `Consumer name pending metadata · ${selectedIndex + 1}`);
        addDetail(provenance, 'Office', office);
        if(selected.kind!=='default') addDetail(provenance, 'Gate origin', selected.gateLabel || 'unavailable');
        if(selected.kind!=='default' && selected.gateOAuthStatus) addDetail(provenance, 'Gate Consent', selected.gateOAuthStatus);
        if(selected.kind!=='default') {
            addDetail(technicalProvenance, 'Gate', selected.context.gate);
            addDetail(technicalProvenance, 'Account', selected.context.account);
            addDetail(technicalProvenance, 'Consumer', selected.context.consumer);
            addDetail(technicalProvenance, 'Gate origin', selected.gateLabel || 'unavailable');
        }
        addDetail(technicalProvenance, 'Office', selected.context.office);
        addDetail(technicalProvenance, 'Desk ID', selected.context.deskId ?? 'unavailable');
        addDetail(technicalProvenance, 'Desk route', selected.context.desk ?? 'unavailable');
        const officeMetadata=selected.kind==='default'?(selected.officeNames??[]):selected.officeMetadata?[selected.officeMetadata]:[];
        if(officeMetadata.length){
            officeMetadata.forEach((/** @type {any} */ metadata,/** @type {number} */ index)=>{
                const context=`${metadata.gateLabel||metadata.gate||'Gate unavailable'} / ${metadata.account||'Account unavailable'}`;
                addDetail(technicalProvenance, officeMetadata.length>1?`Office Code · ${context}`:'Office Code',metadata.officeCode||'unset');
                addDetail(technicalProvenance, officeMetadata.length>1?`Office Code provenance · ${index+1}`:'Office metadata source · observed',metadataObservationLabel(metadata));
            });
        }else addDetail(technicalProvenance,'Office metadata','No cached metadata');
        addDetail(technicalProvenance,'Consumer name provenance',metadataObservationLabel(selected.consumerMetadata));
        for (const operation of operations) {
            const item = document.createElement('li');
            const name=document.createElement('strong');name.textContent=`${operation.code} — ${labelFor(operation)}`;
            const catalog=document.createElement('dl');
            addDetail(catalog,'Purpose',operation.purpose||operation.description);
            addDetail(catalog,'Inputs',operation.inputSchema?JSON.stringify(operation.inputSchema):'No input schema declared.');
            addDetail(catalog,'Outputs',operation.outputSchema?JSON.stringify(operation.outputSchema):'No output schema declared.');
            addDetail(catalog,'Effects',operation.effect||operationNotes[operation.code]||'No effect description supplied.');
            item.append(name,catalog);
            technicalOperations.append(item);
        }
        relationshipRecoveryNote.hidden=selected.kind==='default';
        const unchanged = sameCodes(staged, selected.policy);
        const savedAvailableCount=selected.policy.filter((/** @type {string} */ code)=>operations.some(operation=>operation.code===code)).length;
        const savedUnavailableCount=selected.policy.filter((/** @type {string} */ code)=>!operations.some(operation=>operation.code===code)).length;
        saved.textContent = `${unchanged ? 'Saved' : 'Unsaved changes. Saved access remains in effect.'}: ${savedAvailableCount} of ${operations.length} available Operations allowed${savedUnavailableCount?`; ${savedUnavailableCount} unavailable saved`:''}.`;
        administration.hidden = false;
    };
    const refresh = async ({selectFirst = true, preserveStaged = false, resetSelection = false} = {}) => {
        const previousKey = resetSelection ? null : selected ? contextKey(selected) : null;
        const previousDraft = [...staged];
        const keepDraft = (preserveStaged || !stateAvailable) && selected && !sameCodes(staged, selected.policy);
        try {
            records = listPolicies();
            stateAvailable = true;
            selected = records.find(record => contextKey(record) === previousKey) ?? (previousKey ? null : selectFirst ? records[0] : null);
            staged = selected ? keepDraft && contextKey(selected) === previousKey ? previousDraft : [...selected.policy] : previousDraft;
            if (reviewed && (!selected || contextKey(selected) !== reviewed.targetKey ||
                selected.relationshipRevision!==reviewed.record.relationshipRevision ||
                !sameCodes(selected.policy, reviewed.expected) || !sameCodes(staged, reviewed.codes))) invalidateReview();
            status.textContent = selected ? 'Current Policy state loaded from the Desk Runtime Owner.'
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
        const next=consumerSelect.value === '' ? null : records[Number(consumerSelect.value)] ?? null;
        if(selected && !sameCodes(staged,selected.policy) && !document.defaultView?.confirm?.('Discard unsaved Policy changes?')) {render();return;}
        selected = next;
        staged = selected ? [...selected.policy] : [];
        invalidateReview();
        status.textContent = selected ? 'Review the selected Consumer Policy and Operations before saving.'
            : 'Choose a Consumer relationship Access to review its Policy.';
        render();
    });
    all.addEventListener('click', () => {
        const unavailable=staged.filter(code=>!operations.some(operation=>operation.code===code));
        staged = [...unavailable,...operations.map(operation => operation.code)].sort();
        invalidateReview();
        status.textContent = 'Unsaved changes. Saved access remains in effect.';
        render();
    });
    readOnly.addEventListener('click',()=>{
        const unavailable=staged.filter(code=>!operations.some(operation=>operation.code===code));
        staged=[...unavailable,...operations.filter(operation=>operation.group==='read').map(operation=>operation.code)].sort();
        invalidateReview();
        status.textContent='Unsaved changes. Saved access remains in effect.';
        render();
    });
    clear.addEventListener('click', () => {
        staged = [];
        invalidateReview();
        status.textContent = 'Unsaved changes. Saved access remains in effect.';
        render();
    });
    cancelDraft.addEventListener('click',()=>{if(selected)staged=[...selected.policy];invalidateReview();status.textContent='Draft changes cancelled.';render();});
    search.addEventListener('input',()=>{searchAutoExpand=true;render();});
    collapse.addEventListener('click',()=>{
        expandedGroups.clear();
        searchAutoExpand=false;
        flatReadInitiallyOpen=false;
        /** @param {HTMLElement} parent */ const collapseNested=parent=>{
            for(const child of parent.children){
                const nested=/** @type {any} */ (child);
                if(nested.tag==='details'||nested.tagName==='DETAILS')nested.open=false;
                collapseNested(/** @type {HTMLElement} */ (child));
            }
        };
        collapseNested(groupList);
        catalogueHeading.scrollIntoView?.({block:'start'});
    });
    review.addEventListener('click', () => {
        if (!selected || !stateAvailable || saving) return;
        const selectedIndex=records.indexOf(selected);
        const targetLabel=policyTargetLabel(selected,selectedIndex);
        const reviewedSnapshot = snapshot({
            targetKey:contextKey(selected),
            targetLabel,
            record:selected,
            context:selected.context,
            expected:[...selected.policy].sort(),
            codes:[...staged].sort(),
        });
        reviewed = reviewedSnapshot;
        reviewTarget.textContent=`Target: ${reviewedSnapshot.targetLabel}`;
        reviewList.replaceChildren();
        for (const operation of operations) {
            const was = reviewedSnapshot.expected.includes(operation.code);
            const now = reviewedSnapshot.codes.includes(operation.code);
            if (was === now) continue;
            const item = document.createElement('li'); item.textContent = `${now ? 'Allow' : 'Deny'} ${labelFor(operation)} [${operation.code}]${now && operation.effect ? ` — ${operation.effect}` : ''}`; reviewList.append(item);
        }
        const availableCodes=new Set(operations.map(operation=>operation.code));
        const unavailableCodes=[...new Set([...reviewedSnapshot.expected,...reviewedSnapshot.codes])].filter(code=>!availableCodes.has(code)).sort();
        for(const code of unavailableCodes){
            const was=reviewedSnapshot.expected.includes(code),now=reviewedSnapshot.codes.includes(code);
            if(was===now)continue;
            const item=document.createElement('li');item.textContent=`${now?'Allow':'Deny'} ${code} — unavailable saved Operation`;reviewList.append(item);
        }
        reviewChanged = !sameCodes(reviewedSnapshot.codes, reviewedSnapshot.expected);
        reviewPanel.hidden = false; save.disabled = !stateAvailable || saving || !reviewChanged;
        reviewPanel.scrollIntoView?.({block:'start'});
        reviewPanel.focus?.();
    });
    cancel.addEventListener('click', () => {if (selected) staged = [...selected.policy]; invalidateReview(); render();});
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
    save.addEventListener('click', async () => {
        const reviewedSnapshot = reviewed;
        if (!selected || !stateAvailable || saving || !reviewChanged || !reviewedSnapshot || contextKey(selected) !== reviewedSnapshot.targetKey ||
            !sameCodes(staged, reviewedSnapshot.codes)) return;
        const submitted = [...reviewedSnapshot.codes];
        const targetKey = reviewedSnapshot.targetKey;
        const targetContext = reviewedSnapshot.context;
        const expected = [...reviewedSnapshot.expected];
        saving = true;
        status.textContent = 'Saving through the active Desk Runtime Owner…';
        render();
        try {
            const result = await savePolicy({record:reviewedSnapshot.record,context:targetContext, expected, codes:submitted});
            if (result.status === 'cancelled') {
                status.textContent = 'Save cancelled. The staged edits remain unsaved.';
                return;
            }
            const target = records.find(record => contextKey(record) === targetKey);
            if (!target) throw Error('Reviewed Policy target is no longer available');
            const savedRecord = {...target, policy:[...result.operationCodes]};
            records = records.map(record => contextKey(record) === targetKey ? savedRecord : record);
            selected = savedRecord;
            staged = [...result.operationCodes];
            invalidateReview();
            status.textContent = 'Policy saved by the Desk Runtime Owner.';
        } catch {
            const observed = await refresh({selectFirst:false, preserveStaged:true});
            if (!observed.available) {
                status.textContent = 'Save result is unknown. Policy state is unavailable; the staged edits remain local and were not retried.';
            } else {
                const current = records.find(record => contextKey(record) === targetKey);
                if (!current) {
                    status.textContent = 'The selected Consumer is no longer available. Its staged edits remain isolated; choose another Consumer deliberately.';
                } else if (sameCodes(current.policy, submitted)) {
                    status.textContent = 'Save result is unconfirmed. The current Policy matches the staged edits; review the state before any deliberate retry.';
                } else if (!sameCodes(current.policy, expected)) {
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
    const prepareTargetChange=()=>{
        if(!selected||sameCodes(staged,selected.policy))return true;
        if(!document.defaultView?.confirm?.('Discard unsaved Policy changes?'))return false;
        staged=[...selected.policy];
        invalidateReview();
        render();
        return true;
    };
    const hasUnsavedChanges=()=>Boolean(selected&&!sameCodes(staged,selected.policy));
    return Object.freeze({ready, refresh, prepareTargetChange,hasUnsavedChanges});
}
