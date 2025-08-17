require('dotenv').config()
const express = require('express')
const cors = require('cors')
const app = express()
const port = 3000
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const admin = require("firebase-admin");

//MiddleWare 
app.use(cors())
app.use(express.json())


const serviceAccount = require("./firebase_admin.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@swajan48.9pzqlth.mongodb.net/?retryWrites=true&w=majority&appName=Swajan48`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        // await client.connect();
        const usersCollection = client.db('Blood_DonorDb').collection('users');
        const requestsCollection = client.db('Blood_DonorDb').collection('requests');
        const postsCollection = client.db('Blood_DonorDb').collection('posts');

        ///// start custom middleware /////
        const verifyFbToken = async (req, res, next) => {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return res.status(401).send({ message: 'unauthorized access' });
            }
            const token = authHeader.split(' ')[1]
            if (!token) {
                return res.status(401).send({ message: 'unauthorized access' });
            }

            // verify token
            try {
                const decoded = await admin.auth().verifyIdToken(token)
                req.decoded = decoded;
                next()
            }
            catch (error) {
                return res.status(403).send({ message: 'forbidden access' });
            }
        }

        const verifyAdmin = async (req, res, next) => {
            const user = await usersCollection.findOne({
                email: req.decoded.email
            })
            if (user.role === 'admin') {
                next()
            } else {
                res.status(401).send({ message: "Unauthorized" })
            }
        }
        ///// end middleware /////


        app.get('/all-users', verifyFbToken, verifyAdmin, async (req, res) => {
            const adminEmail = 'swajan@gmail.com'
            const result = await usersCollection.find({ email: { $ne: adminEmail } }).toArray();
            res.send(result)
        })

        app.get('/get-user-role', verifyFbToken, async (req, res) => {
            const user = await usersCollection.findOne({
                email: req.decoded.email
            })
            res.send({ message: 'ok', role: user.role })
        })

        app.get('/donation-requests/:id', verifyFbToken, async (req, res) => {
            const id = req.params.id
            const query = { _id: new ObjectId(id) }
            const result = await requestsCollection.findOne(query)
            res.send(result)
        })

        app.get('/get-recent-requests', verifyFbToken, async (req, res) => {
            const email = req.query.email;
            const result = await requestsCollection.find({ requesterEmail: email })
                .sort({ donationDate: -1 })
                .limit(3)
                .toArray();
            res.send(result);
        });

        app.get('/my-donation-requests', verifyFbToken, async (req, res) => {
            try {
                const email = req.query.email;
                const result = await requestsCollection.find({ requesterEmail: email }).toArray();
                res.send(result);
            } catch (error) {
                console.error(error);
                res.status(500).send({ message: 'Failed to fetch donation requests' });
            }
        });

        app.get('/get-user-status', verifyFbToken, async (req, res) => {
            const user = await usersCollection.findOne({
                email: req.decoded.email
            })
            res.send({ message: 'ok', status: user.status })
        })

        app.get('/all-donation-requests', verifyFbToken, async (req, res) => {
            const result = await requestsCollection.find().toArray()
            res.send(result)
        })

        app.get('/all-posts', verifyFbToken, async (req, res) => {
            const result = await postsCollection.find().toArray()
            res.send(result)
        })

        app.get('/all-blogs', async (req, res) => {
            const result = await postsCollection.find({ status: 'publish' }).toArray()
            res.send(result)
        })

        app.get('/all-blogs/:id', async (req, res) => {
            const id = req.params.id
            const result = await postsCollection.findOne({ _id: new ObjectId(id) })
            res.send(result)
        })

        app.get('/pending-requests', async (req, res) => {
            const result = await requestsCollection.find({ donationStatus: 'pending' }).toArray()
            res.send(result)
        })

        app.get('/all-posts', verifyFbToken, async (req, res) => {
            const result = await postsCollection.find().toArray()
            res.send(result)
        })

        app.post('/all-users', async (req, res) => {
            const newUser = req.body
            const existingUser = await usersCollection.findOne({ email: newUser.email });
            if (existingUser) {
                return res.status(409).send({ message: 'User already exists' });
            }
            const result = await usersCollection.insertOne(newUser)
            res.send(result)
        })

        app.post('/donation-requests', async (req, res) => {
            const newRequest = req.body
            const result = await requestsCollection.insertOne(newRequest)
            res.send(result)
        })

        app.post('/add-blog', verifyFbToken, async (req, res) => {
            const newPost = req.body
            const result = await postsCollection.insertOne(newPost)
            res.send(result)
        })

        app.put('/update-request/:id', async (req, res) => {
            const id = req.params.id
            const updatedData = req.body
            const result = await requestsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: updatedData })
            res.send(result)
        })

        app.patch('/donation-requests/:id', async (req, res) => {
            const id = req.params.id;
            const { newStatus, donorName, donorEmail } = req.body;
            const result = await requestsCollection.updateOne(
                { _id: new ObjectId(id) },
                {
                    $set: {
                        donationStatus: newStatus,
                        donorName,
                        donorEmail
                    }
                }
            );
            res.send(result);
        });

        app.patch('/update-role', verifyFbToken, verifyAdmin, async (req, res) => {
            const email = req.query.email
            const { updatedRole } = req.body
            const result = await usersCollection.updateOne(
                { email: email },
                { $set: { role: updatedRole } })
            res.send(result)
        })

        app.patch('/update-user-status', verifyFbToken, verifyAdmin, async (req, res) => {
            const email = req.query.email
            const { updatedStatus } = req.body
            const result = await usersCollection.updateOne(
                { email: email },
                { $set: { status: updatedStatus } })
            res.send(result)
        })

        app.patch('/update-blog-status/:id', verifyFbToken, verifyAdmin, async (req, res) => {
            const id = req.params.id
            const { updatedStatus } = req.body
            const result = await postsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { status: updatedStatus } })
            res.send(result)
        })

        app.delete('/donation-requests/:id', async (req, res) => {
            const id = req.params.id
            const query = { _id: new ObjectId(id) }
            const result = await requestsCollection.deleteOne(query)
            res.send(result)
        })

        app.delete('/delete-post/:id', async (req, res) => {
            const id = req.params.id
            const query = { _id: new ObjectId(id) }
            const result = await postsCollection.deleteOne(query)
            res.send(result)
        })

        // Send a ping to confirm a successful connection
        // await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);


app.get('/', (req, res) => {
    res.send('Hello World!')
})

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
