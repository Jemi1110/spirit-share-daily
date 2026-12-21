from rest_framework.permissions import BasePermission


class IsOwnerOrReadOnly(BasePermission):
    """
    Only the owner of an object can edit or delete it.

    Other actions on the object (like, pray, comment...) are left to the
    view's own permissions, since they are meant for other users.
    """
    message = 'Only the owner can modify this.'

    def has_object_permission(self, request, view, obj):
        if request.method not in ('PUT', 'PATCH', 'DELETE'):
            return True
        return self.get_owner(obj) == request.user

    def get_owner(self, obj):
        if hasattr(obj, 'bible_version'):  # Verses belong to whoever uploaded the Bible
            obj = obj.bible_version
        return obj.owner if hasattr(obj, 'owner') else obj.user
