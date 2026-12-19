Backend - order controller
export async function updateOrderStatus(req, res) {
    try {
        const orderId = req.params.id
        const status = req.body?.status

        const updatedOrder = await orderService.updateStatus(
            orderId,
            status,
            req.loggedinUser
        )

        if (updatedOrder.status === 'approved') {
            try {
                await socketService.emitToUser({
                    type: 'order-approved',
                    data: updatedOrder,
                    userId: updatedOrder.buyer._id,
                })
            } catch (err) {
                logger.error('Failed to notify the buyer about an approved order', err)
            }
        }

        res.json(updatedOrder)
    } catch (err) {
         logger.error('Failed to update order status', err)
        res.status(400).send({ err: err.message || 'Failed to update order status', })
    }
}

Backend - socket service
async function emitToUser({ type, data, userId }) {
    userId = userId.toString()
    const sockets = (await _getAllSockets()).filter(socket => socket.userId === userId)

    if (sockets.length) {
        sockets.forEach(socket => {
            logger.info(`Emitting event: ${type} to user: ${userId} socket [id: ${socket.id}]`)
            socket.emit(type, data)
        })
    } else {
        logger.info(`No active socket for user: ${userId}`)
    }
}

Frontend
export function RootCmp() {
    const userId = useSelector(storeState => storeState.userModule.user?._id)
    const navigate = useNavigate()
    const isStayDetails = !!useMatch('/stay/:stayId')
    const isHostReservations = !!useMatch('/hosting/reservations')
    const isTrips = !!useMatch('/trips')
    const [orderNotification, setOrderNotification] = useState(null)

    useEffect(() => {
        setOrderNotification(null)
    }, [userId])

    useEffect(() => {
        if (!userId) return

        async function onNewOrderCreated(order) {
            if ((order?.hostId || order?.host?._id) !== userId) return

            setOrderNotification({ type: 'new', order })

            if (!isHostReservations) return

            try {
                await loadOrders({ hostId: userId })
            } catch (err) {
                showErrorMsg('Cannot refresh reservations')
            }
        }

        async function onOrderApproved(order) {
            if (order?.buyer?._id !== userId || order.status !== 'approved') return

            setOrderNotification({ type: 'approved', order })

            if (!isTrips) return

            try {
                await loadOrders({ buyerId: userId })
            } catch (err) {
                showErrorMsg('Cannot refresh trips')
            }
        }

        socketService.on(SOCKET_EVENT_NEW_ORDER_CREATED, onNewOrderCreated)
        socketService.on(SOCKET_EVENT_ORDER_APPROVED, onOrderApproved)

        return () => {
            socketService.off(SOCKET_EVENT_NEW_ORDER_CREATED, onNewOrderCreated)
            socketService.off(SOCKET_EVENT_ORDER_APPROVED, onOrderApproved)
        }
    }, [userId, isHostReservations, isTrips])

    function onViewOrders() {
        const destination = orderNotification.type === 'approved'
            ? '/trips'
            : '/hosting/reservations'

        setOrderNotification(null)
        navigate(destination)
    }

    const isApprovalNotification = orderNotification?.type === 'approved'
    const isVisibleNotification = isApprovalNotification
        ? orderNotification.order.buyer?._id === userId
        : (orderNotification?.order.hostId || orderNotification?.order.host?._id) === userId

    return (
        <div className="main-container">
            {orderNotification && isVisibleNotification && (
                <Modal
                    title={isApprovalNotification
                        ? 'Reservation approved'
                        : 'New reservation request'}
                    onClose={() => setOrderNotification(null)}
                >
                    <p>
                        {isApprovalNotification
                            ? `Your reservation for ${orderNotification.order.stay?.name || 'your stay'} was approved.`
                            : `${orderNotification.order.buyer?.fullname || 'A guest'} requested to book ${orderNotification.order.stay?.name || 'your listing'}.`}
                    </p>
                    <button type="button" onClick={onViewOrders}>
                        {isApprovalNotification ? 'Go to my trips' : 'View reservations'}
                    </button>
                </Modal>
            )}
        </div>
    )
}