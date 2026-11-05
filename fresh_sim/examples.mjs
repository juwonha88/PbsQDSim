// Only source-audited paper inputs may be exposed to users.
import {PAPER_EXAMPLES,PAPER_EXAMPLE_INFO} from './research/paper-examples.mjs';
export function examples(){return structuredClone(PAPER_EXAMPLES);}
export function exampleInfo(){return structuredClone(PAPER_EXAMPLE_INFO);}
