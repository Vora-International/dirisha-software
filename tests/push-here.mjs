// Loaded into the app by tests/up.sh: messages for Google's push service go to tests/mail.mjs instead
import http from 'node:http';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
const real = https.request;
https.request = (o, ...x) =>
  o?.hostname === 'fcm.googleapis.com'
    ? http.request({ method: o.method, headers: o.headers, path: o.path, host: 'localhost', port: 4464 }, ...x)
    : real(o, ...x);
syncBuiltinESMExports();
