import {beforeEach,describe,expect,it,vi} from 'vitest'
import {radiusIntegrationService} from './radius-integration.service'
const api=vi.hoisted(()=>({get:vi.fn(),post:vi.fn(),put:vi.fn()}))
vi.mock('./api',()=>({default:api}))
beforeEach(()=>{vi.clearAllMocks();for(const method of Object.values(api)) method.mockResolvedValue({data:{ok:true}})})
describe('RADIUS API contract',()=>{
 it('loads tenant config and bounded history without supplying a tenant override',async()=>{await radiusIntegrationService.get();await radiusIntegrationService.history();expect(api.get.mock.calls).toEqual([['/integrations/radius'],['/integrations/radius/history']])})
 it('preserves secret omission and explicit secondary removal in update',async()=>{const input={enabled:false,address:'10.1.1.1',port:1812,timeoutMs:500,secondary:null};await radiusIntegrationService.save(input);expect(api.put).toHaveBeenCalledWith('/integrations/radius',input);expect(api.put.mock.calls[0][1]).not.toHaveProperty('secret')})
 it('posts ephemeral diagnostic and recovery credentials only to their endpoints',async()=>{await radiusIntegrationService.test({username:'lab',password:'temporary'});await radiusIntegrationService.recover({password:'local',token:'123456'});expect(api.post.mock.calls).toEqual([['/integrations/radius/test-authentication',{username:'lab',password:'temporary'}],['/integrations/radius/recover',{password:'local',token:'123456'}]])})
 it('propagates server failure without fabricating a successful configuration',async()=>{const failure=new Error('unavailable');api.put.mockRejectedValue(failure);await expect(radiusIntegrationService.save({enabled:false,address:'10.1.1.1',port:1812,timeoutMs:500})).rejects.toBe(failure)})
})
