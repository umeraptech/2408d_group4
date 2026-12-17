const request = require('supertest');
const app = require('../src/app');
const ApiResponse = require('../src/utils/ApiResponse');

describe('GET /api/health', () => {
  it('returns 200 with success envelope', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });
});

describe('unknown route', () => {
  it('returns 404 with success:false', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('ApiResponse', () => {
  it('success builds envelope', () => {
    expect(ApiResponse.success({ a: 1 }, 'ok', 201)).toEqual({
      success: true,
      status: 201,
      message: 'ok',
      data: { a: 1 },
    });
  });

  it('error builds envelope', () => {
    expect(ApiResponse.error('bad', 400)).toEqual({
      success: false,
      status: 400,
      message: 'bad',
    });
  });
});
