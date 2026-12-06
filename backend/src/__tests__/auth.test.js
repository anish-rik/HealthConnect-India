/**
 * auth.test.js — Tests for /api/auth routes.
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

const validUser = {
  name: 'Test User',
  email: 'test@example.com',
  phone: '9876543210',
  password: 'Password123',
  confirmPassword: 'Password123',
};

describe('POST /api/auth/register', () => {
  it('returns 201 with valid data', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('token');
  });

  it('returns 409 with duplicate phone', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, email: 'other@example.com' });
    expect(res.status).toBe(409);
  });

  it('returns 400 with password shorter than 8 chars', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: 'ab1', confirmPassword: 'ab1' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser);
  });

  it('returns 200 with token for correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ phone: validUser.phone, password: validUser.password });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('token');
  });

  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ phone: validUser.phone, password: 'WrongPass1' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/profile', () => {
  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/auth/profile');
    expect(res.status).toBe(401);
  });

  it('returns 200 with valid token', async () => {
    const reg = await request(app).post('/api/auth/register').send(validUser);
    const token = reg.body.data.token;
    const res = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('email', validUser.email);
  });
});
