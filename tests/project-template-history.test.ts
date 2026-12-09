import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectProjectTemplateHistory} from '../lib/project-template-history.ts';

function fixture() {
 const stack: Record<string, unknown>[] = [{studioNavigationIndex: 2, framework: 'keep'}];
 let index = 0;
 const listeners = new Set<() => void>();
 const host = {
  location: {href: 'https://recordroom.test/#/home/project'},
  history: {
   get state() {return stack[index]},
   pushState(state: Record<string, unknown>) {stack.splice(index + 1);stack.push(state);index++},
   replaceState(state: Record<string, unknown>) {stack[index] = state},
   back() {if (index > 0) {index--;for (const fn of [...listeners]) fn()}},
  },
  addEventListener(_: string, fn: () => void) {listeners.add(fn)},
  removeEventListener(_: string, fn: () => void) {listeners.delete(fn)},
 };
 return {host: host as unknown as Parameters<typeof connectProjectTemplateHistory>[0], stack, listeners};
}
test('mouse Back returns from the template boundary while preserving the project URL and framework state', () => {
 const f = fixture();let returned = 0;
 const h = connectProjectTemplateHistory(f.host, () => returned++);
 assert.equal(f.stack.length, 2);
 f.host.history.back();
 assert.equal(returned, 1);
 assert.equal(f.host.location.href, 'https://recordroom.test/#/home/project');
 assert.equal(f.host.history.state.framework, 'keep');
 h.dispose();assert.equal(f.listeners.size, 0);
});
test('the top arrow consumes the boundary once and repeated template visits return to the same form', () => {
 const f = fixture();let callbacks = 0;
 let h = connectProjectTemplateHistory(f.host, () => callbacks++);
 h.close();h.dispose();
 assert.equal(callbacks, 0);
 assert.equal(f.host.history.state.studioNavigationIndex, 2);
 assert.equal(f.stack[1].rrProjectTemplates, undefined);
 h = connectProjectTemplateHistory(f.host, () => callbacks++);
 h.close();h.dispose();
 assert.equal(f.stack.length, 2);
 assert.equal(f.host.history.state.rrProjectTemplates, undefined);
});
