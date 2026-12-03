/** Align saved attachment defaults with a Resource catalog only when the Resource opts in. */
/** @param {{snapshot:()=>any;setDefaultExposition:(office:string,codes:string[])=>Promise<unknown>}} desk @param {readonly string[]} exposition @param {boolean} [enabled] */
export async function synchronizeDefaultExposition(desk, exposition, enabled = false) {
    if (!enabled) return;
    const expected = [...exposition].sort();
    for (const attachment of desk.snapshot().attachments ?? []) {
        if (JSON.stringify([...(attachment.defaultExposition ?? [])].sort()) !== JSON.stringify(expected))
            await desk.setDefaultExposition(attachment.office, expected);
    }
}
