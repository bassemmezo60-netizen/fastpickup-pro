export const config = {
  api: {
    bodyParser: false,
  },
};
import { getApiApp } from '../server/app.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const app = getApiApp();

export default function handler(req: any, res: any) {
  const fpRoute = req.query?._fp_route;
  if (fpRoute) {
    const routePath = Array.isArray(fpRoute) ? fpRoute.join('/') : fpRoute;
    const qs = req.url?.includes('?')
      ? req.url.split('?')[1].replace(/(^|&)_fp_route=[^&]*/g, '').replace(/^&/, '')
      : '';
    req.url = `/api/${routePath}${qs ? `?${qs}` : ''}`;
  } else if (req.url === '/api/index') {
    req.url = '/api';
  }
  return app(req, res);
}
