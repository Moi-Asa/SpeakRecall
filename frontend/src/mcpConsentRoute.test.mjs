import test from 'node:test'
import assert from 'node:assert/strict'
import {consentRoute,clearConsent} from './mcpConsentRoute.ts'
test('consent request survives Google/OTP callback without retaining credentials',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}
 const id='12345678-1234-4234-8234-123456789abc'
 assert.equal(consentRoute({hash:'#mcp-consent='+id},storage),id)
 assert.equal(consentRoute({hash:'#access_token=must-not-store'},storage),id)
 assert.deepEqual([...values.values()],[id])
 clearConsent(storage);assert.equal(consentRoute({hash:''},storage),null)
 assert.equal(consentRoute({hash:'#mcp-consent=https://evil.example'},storage),null)
})
