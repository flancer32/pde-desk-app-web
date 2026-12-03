/** Align saved attachment defaults with the current concrete Resource catalog. */
/** @param {{snapshot:()=>any;setDefaultExposition:(office:string,codes:string[])=>Promise<unknown>}} desk @param {string[]} exposition */
export async function synchronizeDefaultExposition(desk, exposition) {
    const expected = [...exposition].sort();
    for (const attachment of desk.snapshot().attachments ?? []) {
        if (JSON.stringify([...(attachment.defaultExposition ?? [])].sort()) !== JSON.stringify(expected))
            await desk.setDefaultExposition(attachment.office, expected);
    }
}
