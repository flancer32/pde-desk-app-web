// Default single-Desk regression composition; concrete applications supply this entry.
import {echoAdapter} from './echo.mjs';
export {qualifyEcho as qualifyDefinition} from './echo-definition.mjs';
export const adapters = [echoAdapter];
export const initialGrants = ['call'];
export const presentation = null;
