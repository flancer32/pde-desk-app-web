import test from 'node:test';
import assert from 'node:assert/strict';
import {connectOwnerBroker} from '../../web/owner-broker.mjs';

/** @param {Record<string,any>} messages */
function brokerWith(messages) {
    /** @type {any} */ let worker;
    class SharedWorkerMock {
        /** @param {URL} _url @param {object} _options */
        constructor(_url, _options) {
            worker = this;
            this.port = {
                onmessage:/** @type {any} */ (null),
                start() {}, close() {},
                postMessage(/** @type {any} */ message) {
                    const response = messages[message.type];
                    if (response) queueMicrotask(() => this.onmessage?.({data:{...response, requestId:message.requestId}}));
                },
            };
        }
    }
    const broker = /** @type {any} */ (connectOwnerBroker({SharedWorkerCtor:/** @type {any} */ (SharedWorkerMock)}));
    return {broker, get worker() {return worker;}};
}

test('duplicate Desk discovers and verifies the existing Runtime Owner, then reports disconnection', async() => {
    const runtimeId = 'runtime-owner-123';
    const {broker, worker} = brokerWith({discover:{type:'owner',runtimeId}, ping:{type:'pong',runtimeId}});
    /** @type {any[]} */ const states = [];
    broker.onState((/** @type {any} */ message) => states.push(message));

    const discovered = await broker.discover();
    assert.equal(discovered.runtimeId, runtimeId);
    assert.equal(await broker.ping(), runtimeId);
    worker.port.onmessage({data:{type:'disconnected'}});
    assert.deepEqual(states.map(message => message.type), ['owner', 'pong', 'disconnected']);
    broker.close();
});

test('owner discovery reports unavailable when no Runtime Owner is registered', async() => {
    const {broker} = brokerWith({discover:{type:'unavailable'}});
    assert.equal(await broker.discover(), null);
    broker.close();
});
