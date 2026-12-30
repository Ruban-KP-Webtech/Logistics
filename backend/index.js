const express = require('express');
const app = express();
const cors = require('cors');
const bodyParser = require('body-parser');
var cookieParser = require('cookie-parser');
const passport = require('passport');
const env = require('dotenv');
env.config();
const port = process.env.PORT;
const path = require('path');
// const HOST = '192.168.0.103';


// Middleware setup
app.use(cors({ origin: '*', credentials: true }));
app.use(cookieParser()); 
// bookings carry every tab as JSON → allow bigger bodies than the 100kb default
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '20mb' }));

// Set the view engine to hbs
app.set('view engine', 'hbs');

// Set the views directory
app.set('views', path.join(__dirname, 'app', 'controller', 'views'));



//static folder
// newer image types the built-in list doesn't know: without these the browser downloads them instead of showing them
const EXTRA_TYPES = { '.avif': 'image/avif', '.webp': 'image/webp', '.heic': 'image/heic', '.heif': 'image/heif', '.jfif': 'image/jpeg' };
app.use('/n1/public', express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    const type = EXTRA_TYPES[path.extname(filePath).toLowerCase()];
    if (type) res.setHeader('Content-Type', type);
  },
}));


// Passport setup
require('./config/passport')(passport);
app.use(passport.initialize());

// Routes

const authRouter = require('./routes/auth');
const commonRouter = require('./routes/common');

app.use('/n1/api', authRouter);
app.use('/n1', commonRouter);



app.get('/n1', (req, res) => {
  res.send(`Health check successful`)
})

app.get('/n1/reset-password', (req, res) => {
    res.render('resetpass', { title: 'Reset Your Password' });
});


app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
 // Construct the response
  const response = {
    status: 0,
    message: err.message || 'Internal Server Error',
    error: err.stack || {} // Include stack trace in the response
  };
  
    res.status(err.status || 500).json(response);

  });


// server
app.listen(port, () => {
  console.log(`server running on port ${port}`);
  // daily mail: leads with a follow-up today → the employee who created them
  require('./app/jobs/leadFollowupReminder.job').start();
});





// URL = http://localhost:2821/n1/
// FRONTEND_URL = http://localhost:4200