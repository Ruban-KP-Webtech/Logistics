const EnquiryFollowupModel = (sequelize, DataTypes) => {
    const EnquiryFollowup = sequelize.define('enquiryFollowup', {
        id:               { type: DataTypes.INTEGER,  primaryKey: true, autoIncrement: true },
        enquiryId:        { type: DataTypes.INTEGER,  allowNull: false },
        followType:       { type: DataTypes.STRING,   allowNull: false },
        contactPerson:    { type: DataTypes.STRING,   allowNull: false },
        visitDate:        { type: DataTypes.DATEONLY, allowNull: false },
        nextFollowupDate: { type: DataTypes.DATEONLY, allowNull: true },
        inTime:           { type: DataTypes.STRING,   allowNull: true },
        outTime:          { type: DataTypes.STRING,   allowNull: true },
        callActivity:     { type: DataTypes.TEXT,     allowNull: false },
        nextAction:       { type: DataTypes.TEXT,     allowNull: true },
        created_by_id:    { type: DataTypes.INTEGER,  allowNull: true },
        status:           { type: DataTypes.TINYINT,  defaultValue: 1 },
    });
    return EnquiryFollowup;
};


module.exports = EnquiryFollowupModel;
