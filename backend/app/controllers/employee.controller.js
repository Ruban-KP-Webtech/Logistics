// "use strict";

// const path      = require("path");
// const fs        = require("fs");
// const bcrypt    = require("bcrypt");
// const multer    = require("multer");
// const Sequelize = require("sequelize");
// const env       = require("dotenv");

// env.config();

// const MODELS        = require("../models");
// const appUtil       = require("../appUtil");

// const Op            = Sequelize.Op;
// const EmployeeModel = MODELS.employee;



// // ─── Multer storage ───────────────────────────────────────────────────────────

// const uploadDir = path.join(process.cwd(), "public", "user");
// if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });


// const userStorage = multer.diskStorage({
//     destination: (req, file, cb) => cb(null, uploadDir),
//     filename:    (req, file, cb) => {
//         const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
//         cb(null, `${Date.now()}-${safe}`);
//     },
// });

// const uploadImage = multer({ storage: userStorage }).single("image");



// // ─── Helpers ──────────────────────────────────────────────────────────────────

// const getAnyAdminFromToken = async (authHeader) =>
//     await appUtil.getEmployeeFromToken(authHeader) || null;

// const getMainAdminFromToken = async (authHeader) => {
//     const emp = await appUtil.getEmployeeFromToken(authHeader);
//     if (!emp || Number(emp.is_admin) !== 1) return null;
//     return emp;
// };

// const hasPermission = (employee, key) => {
//     if (!employee) return false;
//     if (Number(employee.is_admin) === 1) return true;
//     let p = employee.permissions || employee.permission || {};
//     if (typeof p === "string") {
//         try { p = JSON.parse(p); } catch { p = {}; }
//     }
//     return p?.[key] === true;
// };



// // ─── Employees ────────────────────────────────────────────────────────────────

// const listEmployees = async (req, res) => {
//     try {
//         const auth = req.headers.authorization;
//         if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const me = await getAnyAdminFromToken(auth);
//         if (!me) return res.status(403).json({ status: 0, message: "Invalid token" });

//         if (!hasPermission(me, "employees")) {
//             return res.status(403).json({ status: 0, message: "Access denied" });
//         }

//         const { limit = 10, offset = 0, status = null, name = "" } = req.body || {};

//         const where = {};
//         if (status !== null && status !== undefined && status !== "null") {
//             where.status = Number(status);
//         }
//         if (name?.trim()) {
//             const q = name.trim();
//             where[Op.or] = [
//                 { firstname: { [Op.like]: `%${q}%` } },
//                 { lastname:  { [Op.like]: `%${q}%` } },
//                 { email:     { [Op.like]: `%${q}%` } },
//                 { phone:     { [Op.like]: `%${q}%` } },
//             ];
//         }

//         const pageLimit  = parseInt(limit)  || 10;
//         const pageOffset = parseInt(offset) || 0;

//         const { rows, count } = await EmployeeModel.findAndCountAll({
//             where,
//             order:      [["id", "DESC"]],
//             limit:      pageLimit,
//             offset:     pageOffset,
//             attributes: { exclude: ["password"] },
//         });

//         const data = rows.map((item, index) => ({
//             ...item.toJSON(),
//             sno: pageOffset + index + 1,
//         }));

//         return res.json({ status: 1, message: "Employees fetched successfully", count, data });
//     } catch (err) {
//         console.error("listEmployees:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };

// const createEmployee = async (req, res) => {
//     try {
//         const auth = req.headers.authorization;
//         if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const admin = await getMainAdminFromToken(auth);
//         if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

//         uploadImage(req, res, async (uploadErr) => {
//             try {
//                 // return res.json({"req body =" : req.body});
//                 if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

//                 const {
//                     firstname, lastname, email, phone, password,
//                     role, status = 1, is_admin = 0, permissions = "{}",
//                 } = req.body || {};

//                 if (!email || !password) {
//                     return res.status(400).json({ status: 0, message: "Email and password required" });
//                 }

//                 const exists = await EmployeeModel.findOne({ where: { email: email.trim().toLowerCase() } });
//                 if (exists) return res.status(409).json({ status: 0, message: "Email already exists" });

//                 let parsedPermissions = {};
//                 try {
//                     parsedPermissions = typeof permissions === "string"
//                         ? JSON.parse(permissions) : (permissions || {});
//                 } catch { parsedPermissions = {}; }

//                 const created = await EmployeeModel.create({
//                     firstname, lastname,
//                     email:       email.trim().toLowerCase(),
//                     phone, role,
//                     status:      Number(status),
//                     is_admin:    Number(is_admin),
//                     permissions: parsedPermissions,
//                     image:       req.file?.filename || null,
//                     password:    await bcrypt.hash(password, 10),
//                 });

//                 const out = created.toJSON();
//                 delete out.password;

//                 return res.json({ status: 1, message: "Employee created successfully", data: out });

//             } catch (innerErr) {
//                 console.error("createEmployee (inner):", innerErr);
//                 return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
//             }
//         });
//     } catch (err) {
//         console.error("createEmployee:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };

// const updateEmployee = async (req, res) => {
//     try {
//         const auth = req.headers.authorization;
//         if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const admin = await getMainAdminFromToken(auth);
//         if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

//         uploadImage(req, res, async (uploadErr) => {
//             try {
//                 if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

//                 const { id } = req.body || {};
//                 if (!id) return res.status(400).json({ status: 0, message: "Employee id required" });

//                 const emp = await EmployeeModel.findByPk(id);
//                 if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

//                 let parsedPermissions = emp.permissions || {};
//                 if (req.body.permissions !== undefined) {
//                     try {
//                         parsedPermissions = typeof req.body.permissions === "string"
//                             ? JSON.parse(req.body.permissions) : (req.body.permissions || {});
//                     } catch { parsedPermissions = {}; }
//                 }

//                 const data = {
//                     firstname:   req.body.firstname ?? emp.firstname,
//                     lastname:    req.body.lastname  ?? emp.lastname,
//                     phone:       req.body.phone     ?? emp.phone,
//                     role:        req.body.role      ?? emp.role,
//                     status:      req.body.status   !== undefined ? Number(req.body.status)   : emp.status,
//                     is_admin:    req.body.is_admin !== undefined ? Number(req.body.is_admin) : emp.is_admin,
//                     permissions: parsedPermissions,
//                 };

//                 if (req.file?.filename) data.image    = req.file.filename;
//                 if (req.body.password)  data.password = await bcrypt.hash(req.body.password, 10);

//                 await emp.update(data);

//                 const out = emp.toJSON();
//                 delete out.password;

//                 return res.json({ status: 1, message: "Employee updated successfully", data: out });
//             } catch (innerErr) {
//                 console.error("updateEmployee (inner):", innerErr);
//                 return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
//             }
//         });
//     } catch (err) {
//         console.error("updateEmployee:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };

// const deleteEmployee = async (req, res) => {
//     try {
//         const auth = req.headers.authorization;
//         if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

//         const admin = await getMainAdminFromToken(auth);
//         if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

//         const emp = await EmployeeModel.findByPk(req.params.id);
//         if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

//         if (Number(emp.is_admin) === 1) {
//             return res.status(403).json({ status: 0, message: "Main admin cannot be deleted" });
//         }

//         await emp.destroy();
//         return res.json({ status: 1, message: "Employee deleted successfully" });
//     } catch (err) {
//         console.error("deleteEmployee:", err);
//         return res.status(500).json({ status: 0, message: "Server error", error: err.message });
//     }
// };



// // ─── Exports ──────────────────────────────────────────────────────────────────

// module.exports = {
//     listEmployees,
//     createEmployee,
//     updateEmployee,
//     deleteEmployee,
// };



"use strict";

const path      = require("path");
const fs        = require("fs");
const bcrypt    = require("bcrypt");
const multer    = require("multer");
const Sequelize = require("sequelize");
const env       = require("dotenv");

env.config();

const MODELS        = require("../models");
const appUtil       = require("../appUtil");

const { logActivity } = require("./activityLog.controller");

const Op            = Sequelize.Op;
const EmployeeModel = MODELS.employee;



// ─── Multer storage ───────────────────────────────────────────────────────────

const uploadDir = path.join(process.cwd(), "public", "user");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const userStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename:    (req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        cb(null, `${Date.now()}-${safe}`);
    },
});

const uploadImage = multer({ storage: userStorage }).single("image");



// ─── Helpers ──────────────────────────────────────────────────────────────────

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



// ─── Employees ────────────────────────────────────────────────────────────────

const listEmployees = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const me = await getAnyAdminFromToken(auth);
        if (!me) return res.status(403).json({ status: 0, message: "Invalid token" });

        if (!hasPermission(me, "employees")) {
            return res.status(403).json({ status: 0, message: "Access denied" });
        }

        const { limit = 10, offset = 0, status = null, name = "" } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null") {
            where.status = Number(status);
        }
        if (name?.trim()) {
            const q = name.trim();
            where[Op.or] = [
                { firstname: { [Op.like]: `%${q}%` } },
                { lastname:  { [Op.like]: `%${q}%` } },
                { email:     { [Op.like]: `%${q}%` } },
                { phone:     { [Op.like]: `%${q}%` } },
            ];
        }

        const pageLimit  = parseInt(limit)  || 10;
        const pageOffset = parseInt(offset) || 0;

        const { rows, count } = await EmployeeModel.findAndCountAll({
            where,
            order:      [["id", "DESC"]],
            limit:      pageLimit,
            offset:     pageOffset,
            attributes: { exclude: ["password"] },
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: pageOffset + index + 1,
        }));

        return res.json({ status: 1, message: "Employees fetched successfully", count, data });
    } catch (err) {
        console.error("listEmployees:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        uploadImage(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

                const {
                    firstname, lastname, email, phone, password,
                    role, status = 1, is_admin = 0, permissions = "{}",
                } = req.body || {};

                if (!email || !password) {
                    return res.status(400).json({ status: 0, message: "Email and password required" });
                }

                const exists = await EmployeeModel.findOne({ where: { email: email.trim().toLowerCase() } });
                if (exists) return res.status(409).json({ status: 0, message: "Email already exists" });

                let parsedPermissions = {};
                try {
                    parsedPermissions = typeof permissions === "string"
                        ? JSON.parse(permissions) : (permissions || {});
                } catch { parsedPermissions = {}; }

                const created = await EmployeeModel.create({
                    firstname, lastname,
                    email:       email.trim().toLowerCase(),
                    phone, role,
                    status:      Number(status),
                    is_admin:    Number(is_admin),
                    permissions: parsedPermissions,
                    image:       req.file?.filename || null,
                    password:    await bcrypt.hash(password, 10),
                });

                logActivity(req, admin, {
                    module: "EMPLOYEE", action: "CREATE", recordId: created.id,
                    description: `Created employee '${firstname || ""} ${lastname || ""}'.trim() (${created.email})`,
                    meta: { role, is_admin: Number(is_admin) },
                });

                const out = created.toJSON();
                delete out.password;

                return res.json({ status: 1, message: "Employee created successfully", data: out });

            } catch (innerErr) {
                console.error("createEmployee (inner):", innerErr);
                return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
            }
        });
    } catch (err) {
        console.error("createEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const updateEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        uploadImage(req, res, async (uploadErr) => {
            try {
                if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

                const { id } = req.body || {};
                if (!id) return res.status(400).json({ status: 0, message: "Employee id required" });

                const emp = await EmployeeModel.findByPk(id);
                if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

                let parsedPermissions = emp.permissions || {};
                if (req.body.permissions !== undefined) {
                    try {
                        parsedPermissions = typeof req.body.permissions === "string"
                            ? JSON.parse(req.body.permissions) : (req.body.permissions || {});
                    } catch { parsedPermissions = {}; }
                }

                const data = {
                    firstname:   req.body.firstname ?? emp.firstname,
                    lastname:    req.body.lastname  ?? emp.lastname,
                    phone:       req.body.phone     ?? emp.phone,
                    role:        req.body.role      ?? emp.role,
                    status:      req.body.status   !== undefined ? Number(req.body.status)   : emp.status,
                    is_admin:    req.body.is_admin !== undefined ? Number(req.body.is_admin) : emp.is_admin,
                    permissions: parsedPermissions,
                };

                // fields the old handler never saved
                if (req.body.gender !== undefined)      data.gender      = req.body.gender || null;
                if (req.body.designation !== undefined) data.designation = req.body.designation || null;

                // email: lower-case, valid, and not used by another employee
                if (req.body.email !== undefined) {
                    const email = `${req.body.email || ""}`.trim().toLowerCase();
                    if (!email) return res.status(400).json({ status: 0, message: "Email is required" });
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ status: 0, message: "Enter a valid email" });
                    if (email !== `${emp.email || ""}`.toLowerCase()) {
                        const taken = await EmployeeModel.findOne({ where: { email, id: { [Op.ne]: emp.id } } });
                        if (taken) return res.status(409).json({ status: 0, message: "Email already used by another employee" });
                    }
                    data.email = email;
                }

                if (req.body.password && req.body.confirmpassword !== undefined && req.body.confirmpassword !== "" &&
                    req.body.password !== req.body.confirmpassword)
                    return res.status(400).json({ status: 0, message: "Password and Confirm Password don't match" });

                if (req.file?.filename) data.image    = req.file.filename;
                if (req.body.password)  data.password = await bcrypt.hash(req.body.password, 10);

                await emp.update(data);

                logActivity(req, admin, {
                    module: "EMPLOYEE", action: "UPDATE", recordId: emp.id,
                    description: `Updated employee '${emp.firstname || ""} ${emp.lastname || ""}'.trim() (${emp.email})`,
                    meta: {
                        changedFields: Object.keys(data).filter((k) => k !== "password"),
                        passwordChanged: !!req.body.password,
                    },
                });

                const out = emp.toJSON();
                delete out.password;

                return res.json({ status: 1, message: "Employee updated successfully", data: out });
            } catch (innerErr) {
                console.error("updateEmployee (inner):", innerErr);
                return res.status(500).json({ status: 0, message: "Server error", error: innerErr.message });
            }
        });
    } catch (err) {
        console.error("updateEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const deleteEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const emp = await EmployeeModel.findByPk(req.params.id);
        if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

        if (Number(emp.is_admin) === 1) {
            return res.status(403).json({ status: 0, message: "Main admin cannot be deleted" });
        }

        const label = `${emp.firstname || ""} ${emp.lastname || ""}`.trim() || emp.email;
        const empId = emp.id;

        await emp.destroy();

        logActivity(req, admin, {
            module: "EMPLOYEE", action: "DELETE", recordId: empId,
            description: `Deleted employee '${label}'`,
        });

        return res.json({ status: 1, message: "Employee deleted successfully" });
    } catch (err) {
        console.error("deleteEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
    listEmployees,
    createEmployee,
    updateEmployee,
    deleteEmployee,
};