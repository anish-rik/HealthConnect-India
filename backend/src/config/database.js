require('dotenv').config();
const mongoose = require('mongoose');

async function seedDatabaseIfNeeded() {
  const User = require('../models/User');
  const HealthRecord = require('../models/HealthRecord');
  const Appointment = require('../models/Appointment');

  const existing = await User.findOne({ role: 'doctor' });
  if (!existing) {
    // Create a default doctor account on first run
    const demoDoctor = new User({
      name: 'Dr. Anita Desai',
      email: 'dr.desai@healthconnect.in',
      phone: '9876500000',
      password: 'Doctor123!',
      role: 'doctor',
      isVerified: true,
      gender: 'female',
      dateOfBirth: new Date('1980-05-20'),
      address: 'Apollo Hospital, Bangalore',
      language: 'en',
    });
    await demoDoctor.save();
    console.log('✓ Default doctor account created');
  }
}

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthconnect-india';
    
    console.log('Attempting to connect to MongoDB...');
    
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    console.log('✓ MongoDB connected successfully');
    
    await seedDatabaseIfNeeded();
    
    return mongoose.connection;
  } catch (error) {
    console.warn('⚠ MongoDB connection failed:', error.message);
    console.warn('⚠ Falling back to in-memory database (mongodb-memory-server)...');
    
    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongoServer = await MongoMemoryServer.create();
      const memoryUri = mongoServer.getUri();
      
      await mongoose.connect(memoryUri, {
        serverSelectionTimeoutMS: 5000,
      });
      console.log('✓ In-memory MongoDB connected successfully');
      
      await seedDatabaseIfNeeded();
      
      return mongoose.connection;
    } catch (memError) {
      console.error('⚠ Failed to start in-memory database:', memError.message);
      return null;
    }
  }
};

module.exports = connectDB;
