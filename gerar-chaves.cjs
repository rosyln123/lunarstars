// Execute apenas na sua máquina. A saída contém segredos.
const crypto = require('node:crypto')
const vapid = crypto.createECDH('prime256v1')
vapid.generateKeys()
console.log('VAPID_PUBLIC='+vapid.getPublicKey().toString('base64url'))
console.log('VAPID_PRIVATE='+vapid.getPrivateKey().toString('base64url'))
console.log('LUNAR_TOKEN='+crypto.randomBytes(32).toString('hex'))
