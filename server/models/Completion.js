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
        },
        // Japanese animation, which gets its own tab. Only for shows and films; left unset
        // until TMDB has been asked (see lib/anime.js).
        anime: {
            type: Boolean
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
// Cross-user lookups (similar taste, site-wide averages, hot takes)
completionSchema.index({ externalId: 1, mediaType: 1 });

// New shows and films are checked for anime as they're added, wherever they come from
// (search, Plex, imports...). If TMDB doesn't answer, it's left for the next library load.
completionSchema.pre('save', async function () {
    if (!this.isNew || this.anime !== undefined || !['tv', 'movie'].includes(this.mediaType)) return;
    try {
        const { isAnime } = await import('../lib/anime.js');
        this.anime = await isAnime(this.mediaType, this.externalId);
    } catch {
        // checked later
    }
});

export default mongoose.model('Completion', completionSchema);