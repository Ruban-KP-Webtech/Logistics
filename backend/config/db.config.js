// Database settings come from backend/.env (never commit .env).
// See backend/.env.example for the keys.
module.exports = {
    config: {
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        host: process.env.DB_HOST,
        dialect: process.env.DB_DIALECT || "mysql",
        pool: {
            min: 0,
            max: 5,
            acquire: 30000,
            idle: 10000
        },
        quoteIdentifiers: false
    }
}
