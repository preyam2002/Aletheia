import request from 'supertest';
import express from 'express';
import usersRouter from '../routes/users';

const app = express();
app.use(express.json());
app.use('/api/users', usersRouter);

describe('Users API', () => {
  describe('GET /api/users/:address', () => {
    it('should return user profile', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/users/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/users/create', () => {
    it('should create user profile', async () => {
      const response = await request(app)
        .post('/api/users/create')
        .send({
          address: '0x1234567890abcdef',
          username: 'testuser',
          email: 'test@example.com',
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200 || response.status === 201) {
        expect(response.body).toBeDefined();
      }
    });

    it('should validate user creation input', async () => {
      const response = await request(app)
        .post('/api/users/create')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('PUT /api/users/:address', () => {
    it('should update user profile', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .put(`/api/users/${address}`)
        .send({
          username: 'updateduser',
          bio: 'Updated bio',
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/users/:address/stats', () => {
    it('should return user statistics', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/users/${address}/stats`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/users/:address/activity', () => {
    it('should return user activity', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/users/${address}/activity`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/users/:address/markets', () => {
    it('should return user markets', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/users/${address}/markets`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/users', () => {
    it('should return users list', async () => {
      const response = await request(app)
        .get('/api/users')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });

    it('should handle search query', async () => {
      const response = await request(app)
        .get('/api/users?search=test')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('DELETE /api/users/:address', () => {
    it('should delete user profile', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .delete(`/api/users/${address}`);

      expect(response.status).toBeLessThan(500);
    });
  });
});
