/**
 * seed.js — Populate the database with demo data for local development.
 *
 * Usage:
 *   npm run seed             # Creates demo accounts if they don't exist
 *   npm run seed -- --reset  # Drops existing demo data first, then recreates
 *
 * This script REFUSES to run when NODE_ENV=production.
 * Passwords come from SEED_PASSWORD env var or are randomly generated.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const crypto = require('crypto');

if (process.env.NODE_ENV === 'production') {
  console.error('✗ Refusing to run seed in NODE_ENV=production.');
  process.exit(1);
}

const mongoURI = process.env.MONGODB_URI;
if (!mongoURI) {
  console.error('✗ MONGODB_URI is required. Set it in .env or export it before running seed.');
  process.exit(1);
}

const User = require('../src/models/User');
const HealthRecord = require('../src/models/HealthRecord');
const Appointment = require('../src/models/Appointment');

const isReset = process.argv.includes('--reset');

// Generate a readable random password if not supplied via env
function randomPassword() {
  return crypto.randomBytes(8).toString('hex') + 'Aa1!';
}

const SEED_PASSWORD = process.env.SEED_PASSWORD || randomPassword();
const DOCTOR_PASSWORD = process.env.SEED_DOCTOR_PASSWORD || randomPassword();

// Demo ABHA ID (14-digit, clearly fake for testing)
const DEMO_ABHA_ID = '90000000000001';

async function seed() {
  await mongoose.connect(mongoURI, { serverSelectionTimeoutMS: 10000 });
  console.log('✓ Connected to database\n');

  // --- Optional reset ---
  if (isReset) {
    await User.deleteMany({ email: { $in: ['demo@healthconnect.in', 'dr.sharma@healthconnect.in'] } });
    console.log('✓ Existing demo accounts removed (--reset)');
  }

  // --- Demo Patient ---
  let demoUser = await User.findOne({ email: 'demo@healthconnect.in' });
  if (!demoUser) {
    demoUser = new User({
      name: 'Test Patient',
      email: 'demo@healthconnect.in',
      phone: '9000000001',
      password: SEED_PASSWORD,
      role: 'user',
      isVerified: true,
      address: '42, Test Street, Bangalore 560001',
      gender: 'male',
      language: 'en',
      dateOfBirth: new Date('1980-01-01'),
      abhaId: DEMO_ABHA_ID,
      abhaConsentStatus: 'APPROVED',
    });
    await demoUser.save();
    console.log('✓ Demo patient created');
    console.log(`  Email   : demo@healthconnect.in`);
    console.log(`  Password: ${SEED_PASSWORD}  ← save this, printed only once`);
    console.log(`  Phone   : 9000000001`);
    console.log(`  ABHA ID : ${DEMO_ABHA_ID}\n`);
  } else {
    console.log('✓ Demo patient already exists (skipped)');
  }

  // --- Demo Doctor ---
  let demoDoctor = await User.findOne({ email: 'dr.test@healthconnect.in' });
  if (!demoDoctor) {
    demoDoctor = new User({
      name: 'Dr. Test Doctor',
      email: 'dr.test@healthconnect.in',
      phone: '9000000002',
      password: DOCTOR_PASSWORD,
      role: 'doctor',
      isVerified: true,
      address: 'Test Hospital, Bangalore',
      gender: 'female',
      language: 'en',
      dateOfBirth: new Date('1975-05-15'),
    });
    await demoDoctor.save();
    console.log('✓ Demo doctor created');
    console.log(`  Email   : dr.test@healthconnect.in`);
    console.log(`  Password: ${DOCTOR_PASSWORD}  ← save this, printed only once\n`);
  } else {
    console.log('✓ Demo doctor already exists (skipped)');
  }

  // --- Health Records ---
  const existingRecords = await HealthRecord.countDocuments({ userId: demoUser._id });
  if (existingRecords === 0 || isReset) {
    if (isReset) await HealthRecord.deleteMany({ userId: demoUser._id });

    const records = [
      {
        userId: demoUser._id,
        recordType: 'visit_summary',
        title: 'Annual Health Checkup',
        description: 'Routine annual health screening. Mild fatigue reported.',
        doctor: { name: 'Dr. Test Doctor', qualification: 'MBBS, MD', hospital: 'Test Hospital, Bangalore' },
        date: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
        diagnosis: 'Vitamin D deficiency',
        treatmentPlan: 'Lifestyle modifications, Vitamin D supplementation.',
        medicines: [
          { name: 'Vitamin D3', dosage: '60,000 IU', frequency: 'Once weekly', duration: '8 weeks' },
        ],
        labTests: [
          { testName: 'Vitamin D (25-OH)', result: '12', normalRange: '30-100', unit: 'ng/mL' },
          { testName: 'Fasting Blood Sugar', result: '95', normalRange: '70-100', unit: 'mg/dL' },
        ],
      },
      {
        userId: demoUser._id,
        recordType: 'lab_report',
        title: 'Complete Blood Count (CBC)',
        description: 'Routine CBC as part of annual checkup.',
        doctor: { name: 'Dr. Test Doctor', qualification: 'MBBS, MD', hospital: 'Test Hospital, Bangalore' },
        date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        diagnosis: 'Normal CBC',
        labTests: [
          { testName: 'Hemoglobin', result: '14.5', normalRange: '13.5-17.5', unit: 'g/dL' },
          { testName: 'WBC Count', result: '7000', normalRange: '4000-11000', unit: '/µL' },
        ],
      },
    ];

    await HealthRecord.insertMany(records);
    console.log(`✓ ${records.length} health records created\n`);
  } else {
    console.log('✓ Health records already exist (skipped)');
  }

  // --- Appointments ---
  const existingApts = await Appointment.countDocuments({ userId: demoUser._id });
  if (existingApts === 0 || isReset) {
    if (isReset) await Appointment.deleteMany({ userId: demoUser._id });

    const appointments = [
      {
        userId: demoUser._id,
        doctorId: demoDoctor._id,
        appointmentDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        timeSlot: { startTime: '10:00', endTime: '10:30' },
        reason: 'Annual health checkup review',
        status: 'completed',
        consultationType: 'in-person',
      },
      {
        userId: demoUser._id,
        doctorId: demoDoctor._id,
        appointmentDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        timeSlot: { startTime: '11:00', endTime: '11:30' },
        reason: 'Follow-up consultation',
        status: 'scheduled',
        consultationType: 'in-person',
      },
    ];

    await Appointment.insertMany(appointments);
    console.log(`✓ ${appointments.length} appointments created\n`);
  } else {
    console.log('✓ Appointments already exist (skipped)');
  }

  console.log('✓ Seed complete');
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('✗ Seed failed:', err.message);
  process.exit(1);
});
