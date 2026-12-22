import {mountPolicyEditor} from '../../web/policyEditor.mjs';

// Synthetic fixture only: these Operations do not invoke external services.
const operations = Array.from({length: 300}, (_, index) => {
    const group = `service_${String(Math.floor(index / 25) + 1).padStart(2, '0')}`;
    const name = `operation_${String(index % 25 + 1).padStart(2, '0')}`;
    return {code: `${group}.${name}`, label: `Operation ${index % 25 + 1}`,
        description: `Example operation ${index % 25 + 1} in ${group}.`, group: index % 3 === 0 ? 'read' : index % 3 === 1 ? 'write' : undefined};
});
const record = {kind: 'default', officeName: 'Example Office', context: {deskId:'demo', office:'demo-office'},
    policy: operations.filter((_, index) => index % 4 === 0).map(operation => operation.code)};
const container = document.getElementById('policy');
if (!container) throw new Error('Demo Policy container is missing');
mountPolicyEditor({container, document, operations, groupOperations: new URLSearchParams(location.search).get('view') !== 'flat',
    listPolicies: () => [record], savePolicy: async ({codes}) => {
        record.policy = [...codes];
        return {status: 'saved', operationCodes: [...codes]};
    }});
