export default function Policy() {
    return dep => {
        if (dep.addressKind !== 'teq') return dep;
        if (dep.address === 'Pde_Wire_Api_Crypto') return {...dep, address: 'Pde_Wire_Runtime_WebCrypto'};
        if (dep.address === 'Pde_Wire_Api_WebCrypto') return {...dep, address: 'Fixture_Policy', exportName: 'webCrypto', lifestyle: 'S'};
        return dep;
    };
}
export function webCrypto() {return globalThis.crypto;}
