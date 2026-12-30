// ─────────────────────────────────────────────────────────────────────────────
// LEAD MODELS — same style as employee model
// Register all three in models/index.js, then add the associations below.
// ─────────────────────────────────────────────────────────────────────────────

// ═════════════════════════════ lead.model.js ═════════════════════════════════

const LeadModel = (sequelize, DataTypes) => {
    const Lead = sequelize.define('lead', {

        // ── Primary Key ──────────────────────────────────────────────
        id:               { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

        // ── Company Info ─────────────────────────────────────────────
        companyName:      { type: DataTypes.STRING,  allowNull: false },
        companyProfile:   { type: DataTypes.TEXT,    allowNull: true },
        website:          { type: DataTypes.STRING,  allowNull: true },

        // ── Classification ───────────────────────────────────────────
        // DOMESTIC | OVERSEAS
        domesticOverseas: { type: DataTypes.STRING,  allowNull: true },
        applicableTo:     { type: DataTypes.JSON,  allowNull: true, defaultValue: []  },
        cargoType:        { type: DataTypes.STRING,  allowNull: true },
        serviceType:      { type: DataTypes.JSON,  allowNull: true, defaultValue: []  },
        // HOT | WARM | COLD
        prospect:         { type: DataTypes.STRING,  allowNull: true },
        leadSource:       { type: DataTypes.STRING,  allowNull: true },
        salesContact:     { type: DataTypes.STRING,  allowNull: true },

        // ── Address ──────────────────────────────────────────────────
        address:          { type: DataTypes.TEXT,    allowNull: true },
        city:             { type: DataTypes.STRING,  allowNull: true },
        state:            { type: DataTypes.STRING,  allowNull: true },
        country:          { type: DataTypes.STRING,  allowNull: true },
        pinCode:          { type: DataTypes.STRING,  allowNull: true },

        // ── Contacts ─────────────────────────────────────────────────
        // [{ name, designation, mobile, phone, email, teamsId, keyPerson }]
        contacts:         { type: DataTypes.JSON,    allowNull: true, defaultValue: [] },

        // ── Follow-up ────────────────────────────────────────────────
        nextFollowupDate: { type: DataTypes.DATEONLY, allowNull: true },

        // ── Media ────────────────────────────────────────────────────
        businessCard:     { type: DataTypes.STRING(1255), allowNull: true },

        // ── Audit ────────────────────────────────────────────────────
        created_by_id:    { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id:    { type: DataTypes.INTEGER, allowNull: true },

        // ── Status: 1 = Active/Open | 0 = InActive/Closed | 2 = Deleted
        status:           { type: DataTypes.TINYINT, defaultValue: 1 },

        // ── Virtual ──────────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/lead/`;
            }
        }

    });

    return Lead;
};

module.exports = LeadModel;

