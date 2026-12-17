import {formatTime} from './formatTime.mjs';
import {pageNode,pageStatus,mountOfficeRecoverySelector} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeActivityPage({document,section,capabilities,officeContextSelectionChanged=()=>{}}) {
    const activityStatus=pageStatus(document,section,'Checking available Desk activity…');
    const details=pageNode(document,'p');
    const selection=pageNode(document,'div');
    const records=pageNode(document,'ol',undefined,{'aria-label':'Desk execution observations'});
    const settings=pageNode(document,'a','Open technical settings',{href:'/pde/connections','data-desk-route':'/pde/connections'});
    section.append(selection,details,records,settings);
    let refreshGeneration=0;
    const refresh=async()=>{
        const generation=++refreshGeneration;
        activityStatus.textContent='Checking available Desk activity…';
        selection.replaceChildren();records.replaceChildren();
        try{
            const state=await capabilities.readLocalInstallation();
            if(generation!==refreshGeneration)return;
            if(state?.status!=='available'){
                if(state?.scope==='office'){
                    activityStatus.textContent='Desk activity is blocked until a saved Office is explicitly selected.';
                    const recovery=mountOfficeRecoverySelector({document,state,officeContextSelectionChanged,onSelect:()=>void refresh()});
                    if(recovery)selection.append(recovery);
                }else activityStatus.textContent='Desk activity is unavailable from the active Runtime Owner.';
                details.textContent='No activity is inferred from saved relationships.';
                return;
            }
            if(state.scope==='office'){
                activityStatus.textContent='Activity for the selected Office is unavailable because available execution observations do not verify their Office attribution.';
                details.textContent='No Consumer or Operation attribution is available for these observations.';
                return;
            }
            const snapshot=await capabilities.readLocalDiagnostics();
            if(generation!==refreshGeneration)return;
            if(snapshot?.status!=='available'&&snapshot?.status!=='empty'){
                activityStatus.textContent='Desk execution observations are unavailable.';
                details.textContent='This view reports only Desk-confirmed Resource outcomes available in the local observation window.';
                return;
            }
            const outcomes=new Map([['success','completed successfully'],['execution_error','ended with an execution error'],
                ['not_executed','was not executed'],['unknown','has an unknown outcome']]);
            const observed=(snapshot.records??[]).filter((/** @type {any} */ item)=>item.component==='desk.runtime'&&item.stage==='resource.result'
                &&outcomes.has(item.outcome)).sort((/** @type {any} */ left,/** @type {any} */ right)=>Date.parse(right.time)-Date.parse(left.time));
            const visible=observed.slice(0,30);
            for(const item of visible){
                const row=pageNode(document,'li');
                const time=Date.parse(item.time);
                const when=Number.isFinite(time)?formatTime(time):'Time unavailable';
                row.append(pageNode(document,'time',when,Number.isFinite(time)?{datetime:new Date(time).toISOString()}:{}),
                    pageNode(document,'span',` · Desk execution ${outcomes.get(item.outcome)}.`));
                records.append(row);
            }
            activityStatus.textContent=visible.length
                ?`Showing ${visible.length} available Desk execution ${visible.length===1?'observation':'observations'} for this installation.`
                :'No retained Desk execution outcomes are available. This does not establish that no earlier work occurred.';
            details.textContent=`Up to 30 recent owner-confirmed outcomes are shown; earlier or unobserved work is absent. Consumer and Operation attribution is unavailable.${observed.length>visible.length?' Older available observations are omitted from this view.':''}`;
        }catch{
            if(generation!==refreshGeneration)return;
            activityStatus.textContent='Desk activity is unavailable from the active Runtime Owner.';
            details.textContent='No activity is inferred from saved relationships.';
        }
    };
    return Object.freeze({refresh});
}
