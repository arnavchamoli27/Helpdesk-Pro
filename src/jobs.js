const IORedis = require('ioredis');
const { Queue, Worker } = require('bullmq');
const nodemailer = require('nodemailer');

const url = process.env.REDIS_URL;
const redis = url ? new IORedis(url, { maxRetriesPerRequest: null }) : null;
const cache = url ? new IORedis(url, { maxRetriesPerRequest: 1 }) : null;
const logRedis = (e) => console.error('redis', e.message);
redis?.on('error', logRedis);
cache?.on('error', logRedis);
const smtp = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;

const send = async (mail) => smtp
  ? smtp.sendMail({ from: process.env.MAIL_FROM, ...mail })
  : console.log('[mail skipped]', mail.to, mail.subject);

let queue = null;
if (redis) {
  queue = new Queue('mail', { connection: redis });
  queue.on('error', logRedis);
  const worker = new Worker('mail', (job) => send(job.data), { connection: redis.duplicate() })
    ;
  worker.on('failed', (_, e) => console.error('mail failed', e.message));
  worker.on('error', logRedis);
}
exports.cache = cache;
exports.notify = (to, subject, text) => {
  const mail = { to, subject, text };
  const p = queue ? queue.add('mail', mail, { attempts: 3, backoff: 5000, removeOnComplete: true }) : send(mail);
  p.catch((e) => console.error('notify', e.message));
};
