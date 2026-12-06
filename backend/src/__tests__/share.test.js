/**
 * share.test.js — Tests for /api/share routes.
 */
process.env.JWT_SECRET = 'test-secret-at-least-32-chars-long!!';
process.env.JWT_EXPIRY = '1d';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const request = require('supertest');
const { app } = require('../app');
const { connectTestDb, disconnectTestDb, clearTestDb } = require('./helpers/setupDb');
const ShareToken = require('../models/ShareToken');

beforeAll(async () => {
  await connectTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

async function registerAndGetToken() {
  const phone = String(Math.floor(9000000000 + Math.random() * 999999999)).slice(0, 10);
  const res = await request(app).post('/api/auth/register').send({
    name: 'Share User',
    email: `share${Date.now()}@example.com`,
    phone,
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  return res.body.data.token;
}

describe('Share token lifecycle', () => {
  it('generate → GET /share/public/:token returns 200', async () => {
    const token = await registerAndGetToken();
    const gen = await request(app)
      .post('/api/share/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ expiryHours: 24, label: 'Test share' });
    expect(gen.status).toBe(201);
    const shareToken = gen.body.data.token;

    const pub = await request(app).get(`/api/share/public/${shareToken}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data).toHaveProperty('patient');
  });

  it('revoke → GET /share/public/:token returns 404', async () => {
    const token = await registerAndGetToken();
    const gen = await request(app)
      .post('/api/share/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ expiryHours: 24 });
    const shareToken = gen.body.data.token;

    // List tokens to get the DB _id
    const list = await request(app)
      .get('/api/share/my-tokens')
      .set('Authorization', `Bearer ${token}`);
    const dbId = list.body.data[0].id;

    await request(app)
      .delete(`/api/share/${dbId}`)
      .set('Authorization', `Bearer ${token}`);

    const pub = await request(app).get(`/api/share/public/${shareToken}`);
    expect(pub.status).toBe(404);
  });

  it('expired token → GET /share/public/:token returns 404', async () => {
    // Register a user first so we have a valid userId
    const _token = await registerAndGetToken();
    // Directly insert an expired token
    const st = new ShareToken({
      userId: (await require('../models/User').findOne({}))._id,
      expiresAt: new Date(Date.now() - 1000), // already expired
      isActive: true,
    });
    await st.save();

    const pub = await request(app).get(`/api/share/public/${st.token}`);
    expect(pub.status).toBe(404);
  });
});
