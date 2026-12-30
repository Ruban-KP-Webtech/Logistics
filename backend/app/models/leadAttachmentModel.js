const LeadAttachmentModel = (sequelize, DataTypes) => {
    const LeadAttachment = sequelize.define('leadAttachment', {
 
        id:            { type: DataTypes.INTEGER,       primaryKey: true, autoIncrement: true },
 
        leadId:        { type: DataTypes.INTEGER,       allowNull: false },
        filename:      { type: DataTypes.STRING(1255),  allowNull: false },
        originalName:  { type: DataTypes.STRING(1255),  allowNull: true },
 
        created_by_id: { type: DataTypes.INTEGER,       allowNull: true },
 
        status:        { type: DataTypes.TINYINT,       defaultValue: 1 },
 
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/lead/`;
            }
        }
    });
 
    return LeadAttachment;
};
 
module.exports = LeadAttachmentModel;