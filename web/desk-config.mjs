import {selectConnection} from './connection.mjs';
let configuration;
try {configuration = await selectConnection({window, document});}
catch (error) {
    document.querySelector('#status').textContent = 'Desk connection unavailable: ' + error.message;
    throw error;
}
export default configuration;
