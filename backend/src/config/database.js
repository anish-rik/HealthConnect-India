require('dotenv').config();
const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    console.error('✗ MONGODB_URI environment variable is required but not set. Exiting.');
    process.exit(1);
  }

  // In-memory fallback is only allowed when explicitly opted in during development/test
  const allowMemoryDB =
    (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') &&
    process.env.USE_MEMORY_DB === 'true';

  try {
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    console.log('✓ MongoDB connected successfully');
    return mongoose.connection;
  } catch (error) {
    console.warn('⚠ MongoDB connection failed:', error.message);

    if (!allowMemoryDB) {
      console.error('✗ Cannot start without a database connection in this environment.');
      console.error('  Set USE_MEMORY_DB=true in development to use an in-memory fallback.');
      process.exit(1);
    }

    console.warn('⚠ USE_MEMORY_DB=true — falling back to in-memory MongoDB (data will not persist)...');

    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongoServer = await MongoMemoryServer.create();
      const memoryUri = mongoServer.getUri();

      await mongoose.connect(memoryUri, {
        serverSelectionTimeoutMS: 5000,
      });
      console.log('✓ In-memory MongoDB connected successfully');
      return mongoose.connection;
    } catch (memError) {
      console.error('✗ Failed to start in-memory database:', memError.message);
      process.exit(1);
    }
  }
};

module.exports = connectDB;
