const {queue,dispatch}=require('../lib/jobs')
module.exports=queue.handleNodeCallback(dispatch)
