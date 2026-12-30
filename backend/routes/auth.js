const express = require('express');
const router = express.Router();
const auth = require('../app/controllers/auth.controller')


router.post('/login-admin', auth.adminLogin); 


router.post('/auth/password/forgot',auth.sendPasswordResetEmail);
router.post('/auth/password/reset', auth.resetPassword);
router.post('/auth/password/change', auth.passwordChange);


module.exports = router;
