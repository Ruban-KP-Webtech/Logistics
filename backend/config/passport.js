var LocalStrategy = require("passport-local").Strategy;
var bcrypt = require("bcrypt");
const JwtStrategy = require("passport-jwt").Strategy;
const ExtractJwt = require("passport-jwt").ExtractJwt;
const MODELS = require('../app/models');
const User = MODELS.users;
const Employee = MODELS.employee;

const env = require("dotenv");
env.config();
const Sequelize = require("sequelize");
const Op = Sequelize.Op;
const saltRounds = 10;

const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const randomText = (length) => {
    var result = '';
    var characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return result;
};


module.exports = (passport) => {

    // ── JWT Strategy ────────────────────────────────────────────────────────
    let jwtOptions = {
        jwtFromRequest: ExtractJwt.fromHeader("authorization"),
        secretOrKey: process.env.SECRET_KEY,
    };

    passport.use(
        new JwtStrategy(jwtOptions, (jwt_payload, done) => {
            console.log(jwt_payload, "payload");
            User.findByPk(jwt_payload.id)
                .then((user) => {
                    if (user) return done(null, user);
                    return done(null, false);
                })
                .catch((err) => done(err, false));
        })
    );


    // ── Admin / Employee Login ───────────────────────────────────────────────
    passport.use('login-admin', new LocalStrategy({
        usernameField: 'email',
        passwordField: 'password',
        passReqToCallback: true
    }, async (req, email, password, done) => {
        try {
            const loginValue = (email || '').trim();

            const emp = await Employee.findOne({
                where: {
                    [Op.or]: [{ email: loginValue }, { phone: loginValue }]
                }
            });

            if (!emp) {
                return done(null, false, { message: 'Employee not found.' });
            }

            if (Number(emp.status) === 0) {
                return done(null, false, { message: 'Your account is inactive.' });
            }

            const isPasswordValid = await bcrypt.compare(password, emp.password || '');
            if (!isPasswordValid) {
                return done(null, false, { message: 'Incorrect password.' });
            }

            emp.setDataValue('loginType', 'EMPLOYEE');
            return done(null, emp);

        } catch (err) {
            console.error('Error during admin login:', err);
            return done(err);
        }
    }));


};