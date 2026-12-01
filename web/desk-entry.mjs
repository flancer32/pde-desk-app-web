import('./desk.mjs').then(({startDesk})=>startDesk()).catch(error=>{
    window.__pdeDeskFail?.(error?.deskFailure || 'module');
});

