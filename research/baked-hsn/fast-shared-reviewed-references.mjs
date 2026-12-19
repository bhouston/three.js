import { createHash } from 'node:crypto';
// LF-normalized digests of reviewed committed original fixed-work reports.
export const REVIEWED_REFERENCES = Object.freeze( {
 "5c8fb9bef524edefc288e86b4245c244e797bbbb629bcab7f39b508b0688376c": "fast-preflight-monitor-stratified-1-i100.json",
 "9fc44530cc3ea6a6ab58ed0e35e90db68994b55ef3d2e2eabb10d916258bc8c2": "fast-preflight-monitor-stratified-2-i100.json",
 "f492035091a8c513502c7caf61860b89b15e2d0d8c33d032214509d0c89877be": "fast-preflight-monitor-stratified-3-i2.json",
 "1e27e25c2a44744cf82adebc5e757aff5a854d6d4b649578b6b29cb95ae68090": "fast-preflight-monitor-stratified-4-i2.json",
 "16cefbc54e784974d4a393698a60f093b2492e7daa470dfa7a48d103df888ee0": "fast-preflight-monitor-white-1-i100.json",
 "4609b9c3d47e3f8892af7888866f96029493c72393a2ebe1404809a01e561bc5": "fast-preflight-monitor-white-2-i100.json",
 "6f96d4c7a51608e2fc49cc0397c586acc6e43c9363f7b6bb1de13dcc961184bf": "fast-preflight-monitor-white-3-i2.json",
 "4795a949c817a31e48fc8bc2a37811c38b3b117700a0e2e6038165eb324edd27": "fast-preflight-monitor-white-4-i2.json",
 "9d6655fd8b5f016963b65e8ddf98a3e2fad656b3ca9027e79f8205c09fb59b49": "fast-preflight-monitor-hsn-1-i100.json",
 "619ee7470bb4660f33907b9ce16fb0f1ea2ffed6c717c8b469d6007d32195754": "fast-preflight-monitor-hsn-2-i100.json",
 "8368a75d9a5589537bcb3e369dcfecf245845fa456ab52545e8fc62a458a2c7e": "fast-preflight-monitor-hsn-3-i2.json",
 "60260b8b14420b22aaaf2d9740913b481120a4622724b956be57165d08e00e2d": "fast-preflight-monitor-hsn-4-i2.json"
} );
export function reviewedReference( text ) {
 const normalized = text.replace( /\r\n/g, '\n' );
 const digest = createHash( 'sha256' ).update( normalized ).digest( 'hex' );
 if ( ! Object.hasOwn( REVIEWED_REFERENCES, digest ) ) throw new Error( 'Unreviewed original reference report.' );
 return { reference: JSON.parse( normalized ), digest, name: REVIEWED_REFERENCES[ digest ] };
}
