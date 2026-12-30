    "use strict";

    const { logActivity } = require("./activityLog.controller");


    const jwt        = require("jsonwebtoken");
    const path       = require("path");
    const passport   = require("passport");
    const bcrypt     = require("bcrypt");
    const nodemailer = require("nodemailer");
    const hbs        = require("nodemailer-express-handlebars");
    const multer     = require("multer");
    const Sequelize  = require("sequelize");
    const env        = require("dotenv");

    env.config();

    const MODELS           = require("../models");
    const appUtil          = require("../appUtil");

    const Op               = Sequelize.Op;
    const { fn, col, literal } = require('sequelize');
    const EmployeeModel    = MODELS.employee;



    // ─── Constants ────────────────────────────────────────────────────────────────

    const strongPassword =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;



        // ─── Helpers ──────────────────────────────────────────────────────────────────

    const isInactive = (account) => Number(account.status) === 0;

    const getAnyAdminFromToken = async (authHeader) =>
        await appUtil.getEmployeeFromToken(authHeader) || null;

    const getMainAdminFromToken = async (authHeader) => {
        const emp = await appUtil.getEmployeeFromToken(authHeader);
        if (!emp || Number(emp.is_admin) !== 1) return null;
        return emp;
    };

    const hasPermission = (employee, key) => {
        if (!employee) return false;
        if (Number(employee.is_admin) === 1) return true;
        let p = employee.permissions || employee.permission || {};
        if (typeof p === "string") {
            try { p = JSON.parse(p); } catch { p = {}; }
        }
        return p?.[key] === true;
    };


    // ─── Nodemailer ───────────────────────────────────────────────────────────────

    const transporter = nodemailer.createTransport({
        host:   "smtp.gmail.com",
        port:   465,
        secure: true,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
        tls: { rejectUnauthorized: false },
    });

    transporter.verify((error) => {
        if (error) console.error("SMTP Connection Error:", error);
        else       console.log("SMTP server is ready to take messages");
    });

    transporter.use(
        "compile",
        hbs({
            viewEngine: { defaultLayout: false },
            viewPath:   path.join(__dirname, "views/"),
            extName:    ".hbs",
        })
    );

    // Fire-and-forget mail helper
    const sendMail = (options) => transporter.sendMail(options, () => {});





    // ─── Admin Login ──────────────────────────────────────────────────────────────

    const adminLogin = (req, res, next) => {
        passport.authenticate("login-admin", (err, user, info) => {
            if (err) return next(err);

            if (!user) {
                return res.status(401).json({
                    status:  0,
                    message: info?.message || "Unauthorized access",
                });
            }

            const u = user.toJSON();

            const payload = {
                id:        u.id,
                loginType: "EMPLOYEE",
                is_admin:  u.is_admin ?? null,
                role:      u.role    ?? null,
                email:     u.email   ?? null,
            };

            const token = jwt.sign(payload, process.env.SECRET_KEY, { expiresIn: "7d" });

             logActivity(req, u, { module: "AUTH", action: "LOGIN", description: `${u.email} logged in` });
             
            delete u.password;
            delete u.passwordText;

            return res.json({ status: 1, message: "Login success", user: u, token });
        })(req, res, next);
    };



    // ─── Password ─────────────────────────────────────────────────────────────────

    const sendPasswordResetEmail = async (req, res) => {
        try {
            const email = (req.body.email || "").trim().toLowerCase();


            const emp = await EmployeeModel.findOne({ where: { email } });


            if (!emp) {
                return res.status(400).json({ status: 0, message: "No account found with this email address." });
            }

            const token = jwt.sign(
                { id: emp.id , email: emp.email },
                process.env.SECRET_KEY,
                { expiresIn: "1h" }
            );

            const resetUrl = `${process.env.FRONTEND_URL || "https://admin.navami.com"}/reset-password?token=${encodeURIComponent(token)}`;

            const info = await transporter.sendMail({
                from:     `"Navami." <${process.env.SMTP_USER}>`,
                to:       emp.email,
                subject:  "Navami. - Password Reset",
                template: "forgetPassword",
                context:  { firstname: emp.firstname || emp.name || "User", resetUrl, token },
            });

            return res.status(200).json({
                status:  1,
                message: "Password reset link has been sent to your email.",
                mail:    { messageId: info.messageId, accepted: info.accepted, rejected: info.rejected },
            });
        } catch (err) {
            console.error("sendPasswordResetEmail:", err);
            return res.status(500).json({ status: 0, message: err.message });
        }
    };

    const resetPassword = async (req, res) => {
        try {
            const token    = req.body.token    || req.query.token;
            const password = req.body.password;

            if (!token)    return res.status(200).json({ status: 0, message: "Token is required" });
            if (!password) return res.status(200).json({ status: 0, message: "Password is required" });

            let decoded;
            try { decoded = jwt.verify(token, process.env.SECRET_KEY); }
            catch { return res.status(200).json({ status: 0, message: "Token expired or invalid" }); }


            const account = await EmployeeModel.findByPk(decoded.id);
            if (!account) return res.status(200).json({ status: 0, message: "Account not found" });

            if (isInactive(account)) {
                return res.status(200).json({ status: 0, message: "Your profile is Inactive, Please contact administrator" });
            }

            if (!strongPassword.test(password)) {
                return res.status(200).json({ status: 0, message: "Password must be at least 8 characters, include uppercase, lowercase, digit, and special character." });
            }

            if (bcrypt.compareSync(password, account.password)) {
                return res.status(200).json({ status: 0, message: "New password cannot be the same as old password" });
            }

            account.password = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
            await account.save();

            sendMail({
                from:     `"Navami." <${process.env.SMTP_USER}>`,
                to:       account.email,
                subject:  "Navami. - Password Changed Successfully",
                template: "passChanged",
                context:  { firstname: account.firstname || account.name || "User", email: account.email, role: decoded.role },
            });

            return res.status(200).json({ status: 1, message: "Password changed successfully." });
        } catch (err) {
            console.error("resetPassword:", err);
            return res.status(200).json({ status: 0, message: err.message });
        }
    };

    const passwordChange = async (req, res) => {
        try {
            const auth = req.headers.authorization || "";
            if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

            const emp = await appUtil.getEmployeeFromToken(auth);
            if (!emp) return res.status(403).json({ status: 0, message: "Invalid token" });


            const account = await EmployeeModel.findByPk(emp.id);
            if (!account) return res.status(200).json({ status: 0, message: "Account not found" });

            if (isInactive(account)) {
                return res.status(200).json({ status: 0, message: "Your profile is Inactive, Please contact administrator" });
            }

            const { old_password, new_password } = req.body || {};
            if (!old_password || !new_password) {
                return res.status(200).json({ status: 0, message: "Old and new password are required" });
            }

            if (!strongPassword.test(new_password)) {
                return res.status(200).json({ status: 0, message: "Password must be at least 8 characters, include uppercase, lowercase, digit, and special character." });
            }

            if (!await bcrypt.compare(old_password, account.password)) {
                return res.status(200).json({ status: 0, message: "Old password is incorrect" });
            }

            if (await bcrypt.compare(new_password, account.password)) {
                return res.status(200).json({ status: 0, message: "New password cannot be the same as old password" });
            }

            account.password = await bcrypt.hash(new_password, 10);
            await account.save();

            sendMail({
                from:     `"Navami." <${process.env.SMTP_USER}>`,
                to:       account.email,
                subject:  "Navami. - Password Changed Successfully",
                template: "passChanged",
                context:  { firstname: account.firstname || account.name || "User", email: account.email, },
            });

            return res.status(200).json({ status: 1, message: "Password changed successfully." });
        } catch (err) {
            console.error("passwordChange:", err);
            return res.status(200).json({ status: 0, message: err.message });
        }
    };



    // ─── Exports ──────────────────────────────────────────────────────────────────

    module.exports = {
        adminLogin,

        sendPasswordResetEmail,
        resetPassword,
        passwordChange,

    }