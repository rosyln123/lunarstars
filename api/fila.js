const {queue,dispatch}=require('../lib/jobs')
module.exports=queue.handleNodeCallback(job=>job?.kind==='scr84'?require('./scrim').sendReminder(job):dispatch(job))
