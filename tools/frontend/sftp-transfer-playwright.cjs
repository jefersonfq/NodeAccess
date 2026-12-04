const reviewSftpTransfers = require('./sftp-transfer-review.cjs')

reviewSftpTransfers().then(result => console.log(JSON.stringify(result))).catch(error => {
  console.error(error)
  process.exitCode = 1
})
