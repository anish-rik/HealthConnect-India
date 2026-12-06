/**
 * records.test.js — Tests for /api/records routes.
 */
process.env.JWT_SECRET = 'test-secret-at-least-32-chars-long!!';
process.env.JWT_EXPIRY = '1d';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const request = require('supertest');
const { app } = require('../app');
const { connectTestDb, disconnectTestDb, clearTestDb } = require('./helpers/setupDb');

beforeAll(async () => {
  await connectTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

async function registerAndLogin(overrides = {}) {
  const user = {
    name: 'Record User',
    email: `user${Date.now()}@example.com`,
    phone: String(Math.floor(9000000000 + Math.random() * 999999999)).slice(0, 10),
    password: 'Password123',
    confirmPassword: 'Password123',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(user);
  return { token: res.body.data.token, userId: res.body.data.user.id };
}

const validRecord = {
  recordType: 'visit_summary',
  title: 'Test Visit',
  description: 'A test visit summary',
};

describe('POST /api/records', () => {
  it('creates a record and returns 201', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${token}`)
      .send(validRecord);
    expect(res.status).toBe(201);
    expect(res.body.data).toHaveProperty('_id');
    expect(res.body.data.title).toBe('Test Visit');
  });
});

describe('PUT /api/records/:id', () => {
  it('ignores userId in update body — userId unchanged in DB', async () => {
    const { token, userId } = await registerAndLogin();
    // Create a record
    const create = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${token}`)
      .send(validRecord);
    const recordId = create.body.data._id;

    // Try to change userId to a fake one
    const fakeId = '507f1f77bcf86cd799439011';
    await request(app)
      .put(`/api/records/${recordId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Title', userId: fakeId });

    // Fetch the record and confirm userId is unchanged
    const get = await request(app)
      .get(`/api/records/${recordId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.body.data.userId).toBe(userId);
    expect(get.body.data.title).toBe('Updated Title');
  });
});

describe('GET /api/records/:id', () => {
  it('returns 403 for a different authenticated user', async () => {
    const { token: ownerToken } = await registerAndLogin({ email: 'owner@example.com', phone: '9111111111' });
    const { token: otherToken } = await registerAndLogin({ email: 'other@example.com', phone: '9222222222' });

    const create = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(validRecord);
    const recordId = create.body.data._id;

    const res = await request(app)
      .get(`/api/records/${recordId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(403);
  });
});
