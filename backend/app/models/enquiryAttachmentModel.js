const EnquiryAttachmentModel = (sequelize, DataTypes) => {
    const EnquiryAttachment = sequelize.define('enquiryAttachment', {
        id:            { type: DataTypes.INTEGER,      primaryKey: true, autoIncrement: true },
        enquiryId:     { type: DataTypes.INTEGER,      allowNull: false },
        filename:      { type: DataTypes.STRING(1255), allowNull: false },
        originalName:  { type: DataTypes.STRING(1255), allowNull: true },
        created_by_id: { type: DataTypes.INTEGER,      allowNull: true },
        status:        { type: DataTypes.TINYINT,      defaultValue: 1 },
        path: {
            type: DataTypes.VIRTUAL,
            get() { return `${process.env.URL}public/enquiry/`; }
        }
    });
    return EnquiryAttachment;
};

module.exports = EnquiryAttachmentModel;