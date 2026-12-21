import mongoose from 'mongoose';

const completionSchema = new mongoose.Schema(
    {
        mediaType: {
            type: String,
            enum: ['movie', 'tv', 'book', 'game'], required: true
        },
        status: {
            type: String,
            enum: ['want', 'current', 'done', 'dropped'],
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
            min: 0.5,
            max: 5,
            validate: {
                validator: (v) => Number.isInteger(v * 2),
                message: 'Ratings go in half-star steps.',
            },
        },
        finishedOn: {
            type: String
        },
        // The day you gave up on it, for entries marked dropped
        droppedOn: {
            type: String
        },
        rewatch: {
            type: Boolean,
            default: false
        },
        watchCount: { 
            type: Number, 
            default: 0 
        },
        review: {  
            type: String, 
            default: '' 
        },
        spoiler: { 
            type: Boolean, 
            default: false 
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
        },
        importId: {
            type: String,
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
        delete ret.importId;
        if (ret.spoiler) ret.review = '';
        return ret;
    }
});

// One entry per person per item. Older entries with no externalId are exempt.
completionSchema.index(
  { userId: 1, mediaType: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

export default mongoose.model('Completion', completionSchema);