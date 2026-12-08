import mongoose from 'mongoose';

const completionSchema = new mongoose.Schema(
    {
        mediaType: {
            type: String,
            enum: ['movie', 'tv', 'book', 'game'], required: true
        },
        status: {
            type: String,
            enum: ['want', 'current', 'done'],
            default: 'done'
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        year: {
            type: Number
        },
        rating: {
            type: Number,
            required: function () {
                return this.status === 'done';
            },
            min: 1,
            max: 5
        },
        finishedOn: {
            type: String
        },
        rewatch: {
            type: Boolean,
            default: false
        },
        notes: {
            type: String,
            default: ''
        },
        creator: {
            type: String
        },
        externalId: {
            type: String
        },
        posterUrl: {
            type: String
        },
        userId: {
            type: String,
            required: true,
            index: true
        }
    },
    { timestamps: true }
);

completionSchema.set('toJSON', {
    transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        return ret;
    }
});

// One entry per person per item. Older entries with no externalId are exempt.
completionSchema.index(
  { userId: 1, mediaType: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

export default mongoose.model('Completion', completionSchema);