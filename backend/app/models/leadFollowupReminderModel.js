// leadFollowupReminderModel.js — one row per lead per day a follow-up reminder mail went out.
// UNIQUE (leadId, reminderDate) = a lead is never mailed twice on the same day.

const LeadFollowupReminderModel = (sequelize, DataTypes) => {
    const LeadFollowupReminder = sequelize.define('leadFollowupReminder', {
        id:           { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        leadId:       { type: DataTypes.INTEGER, allowNull: false },
        employeeId:   { type: DataTypes.INTEGER, allowNull: true },
        reminderDate: { type: DataTypes.DATEONLY, allowNull: false },
        email:        { type: DataTypes.STRING, allowNull: true },
        sentAt:       { type: DataTypes.DATE, allowNull: true },
    }, {
        tableName: 'lead_followup_reminders',
        indexes: [{ unique: true, fields: ['leadId', 'reminderDate'] }],
    });
    return LeadFollowupReminder;
};

module.exports = LeadFollowupReminderModel;
