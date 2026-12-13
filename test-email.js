// Usage: npm run test-email you@example.com
// Sends one test e-mail using the SMTP_* settings in .env so you can check that delivery codes will reach customers.
require('dotenv').config();
const nodemailer=require('nodemailer');
const to=process.argv[2];
if(!to){console.log('Usage: npm run test-email your-email@example.com');process.exit(1)}
if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS){console.log('SMTP_HOST, SMTP_USER and SMTP_PASS are not set in .env');process.exit(1)}
const port=Number(process.env.SMTP_PORT)||465;
const t=nodemailer.createTransport({host:process.env.SMTP_HOST,port,secure:port===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},connectionTimeout:10000});
t.sendMail({from:process.env.MAIL_FROM||process.env.SMTP_USER,to,subject:'Sangam test e-mail',text:'If you can read this, delivery codes will reach customers. Check the spam folder if it was not in the inbox.'})
 .then(i=>{console.log('Sent. Server answered:',i.response);console.log('Now open the inbox of',to,'(and the spam folder).')})
 .catch(e=>{console.error('FAILED:',e.message);process.exit(1)});
