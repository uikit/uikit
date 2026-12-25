export function log(instance, eventName) {
    console.log(
        `🔔 %s:%d %c%s`,
        instance.$options.name,
        instance._uid,
        'font-weight:bold;',
        eventName,
        [instance, instance.$el],
    );
}
