# School ERP

A complete school management system with a web admin panel, a REST API backend, and a mobile app for parents, teachers, principal and office staff.

Mobile app repo: https://github.com/Ruban-KP-Webtech/student-app

## Tech stack

- **Admin panel:** Angular 18, TypeScript, Bootstrap
- **Backend:** Node.js, Express, Sequelize, MySQL, JWT authentication with role-based access
- **Mobile app:** React Native (Expo), TypeScript, Expo Router, Zustand

## Features

- Role-based dashboards for principal, office, teachers and parents
- Students and staff management, classes, subjects and academic years
- Attendance with absent alerts to parents, attendance register and summaries
- Homework with photo/PDF attachments
- Exams, timetable, marks entry, results, ranks and PDF report cards
- Fees: terms, fee structure, concessions, dues and reminders, receipts (PDF), and online fee payment with Razorpay
- Notices and notifications with push notifications to the mobile app
- Certificates (TC, bonafide, conduct) as PDFs
- Year-end promotion
- Excel import for students

## Project structure

```
admin-panel/  Angular 18 admin panel
backend/      Node.js + Express + Sequelize + MySQL API
```

## Run locally

Backend:

```bash
cd backend
npm install
# copy .env.example to .env and set your MySQL details
npm run db:sync
npm run seed
npm run dev
```

Admin panel:

```bash
cd admin-panel
npm install
npm start
```

## Author

Rooban C — Angular and Node.js full-stack developer, Chennai, India.
