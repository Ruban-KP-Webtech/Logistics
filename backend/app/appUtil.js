const jwt    = require("jsonwebtoken");
const dotenv = require("dotenv");
dotenv.config();

const MODELS        = require("./models");
const EmployeeModel = MODELS.employee;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const decodeToken = (authHeader) => {
    if (!authHeader) return null;

    const token = authHeader.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : authHeader;

    try {
        return jwt.verify(token, process.env.SECRET_KEY);
    } catch (e) {
        console.error("JWT verify failed:", e.message);
        return null;
    }
};



const getEmployeeFromToken = async (authHeader) => {
    try {
        const decoded = decodeToken(authHeader);
        if (!decoded?.id) return null;

        return await EmployeeModel.findByPk(decoded.id) || null;
    } catch (error) {
        console.error("getEmployeeFromToken:", error.message);
        return null;
    }
};



// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
    getEmployeeFromToken,
}