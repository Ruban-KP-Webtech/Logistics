// companyModel.js — Company master + its branches (one branch = one city / GSTIN)
// Tables: backend/sql/2026-10-27_company_master.sql

const CompanyModel = (sequelize, DataTypes) => {
    const S = () => ({ type: DataTypes.STRING, allowNull: true });

    const Company = sequelize.define('company', {
        id:            { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        companyName:   { type: DataTypes.STRING, allowNull: false },
        companyCode:   S(),
        companyTypes:  { type: DataTypes.JSON, allowNull: true },     // ["SHIPPER","CONSIGNEE",...]
        companyCategory: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'DOMESTIC' },  // DOMESTIC (GSTIN) | OVERSEAS (VAT No)
        panNo:         S(),
        website:       S(),
        remarks:       { type: DataTypes.TEXT, allowNull: true },
        isActive:      { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },
        status:        { type: DataTypes.TINYINT, defaultValue: 1 }, // 1 active | 2 deleted
    }, {
        tableName: 'companies',
    });

    return Company;
};

const CompanyBranchModel = (sequelize, DataTypes) => {
    const S = () => ({ type: DataTypes.STRING, allowNull: true });

    const Branch = sequelize.define('companyBranch', {
        id:            { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        companyId:     { type: DataTypes.INTEGER, allowNull: false },
        city:          { type: DataTypes.STRING, allowNull: false },
        state:         S(),
        country:       { type: DataTypes.STRING, allowNull: true, defaultValue: 'INDIA' },
        pincode:       S(),
        address:       { type: DataTypes.TEXT, allowNull: true },
        gstin:         { type: DataTypes.STRING(15), allowNull: true },   // domestic companies
        vatNo:         { type: DataTypes.STRING(50), allowNull: true },   // overseas companies
        contactPerson: S(),
        phone:         S(),
        email:         S(),
        isDefault:     { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        created_by_id: { type: DataTypes.INTEGER, allowNull: true },
        updated_by_id: { type: DataTypes.INTEGER, allowNull: true },
        status:        { type: DataTypes.TINYINT, defaultValue: 1 }, // 1 active | 2 removed
    }, {
        tableName: 'company_branches',
    });

    return Branch;
};

module.exports = { CompanyModel, CompanyBranchModel };
